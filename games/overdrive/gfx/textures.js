// Procedural textures, painted on canvases once and cached for the whole session.
import * as THREE from 'three';
import { mulberry, hashStr, clamp } from '../util.js';

const cache = new Map();
export const TEX = { scale: 1, aniso: 8 };
export function setTexQuality(scale, aniso) {
  if (scale !== TEX.scale) { for (const t of cache.values()) disposeAny(t); cache.clear(); }
  TEX.scale = scale; TEX.aniso = aniso;
}
function disposeAny(v) { if (!v) return; if (v.isTexture) v.dispose(); else if (typeof v === 'object') for (const k in v) if (v[k]?.isTexture) v[k].dispose(); }
export function disposeTextures() { for (const t of cache.values()) disposeAny(t); cache.clear(); }
function cached(key, fn) { let v = cache.get(key); if (!v) { v = fn(); cache.set(key, v); } return v; }

export function cv(w, h) { const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w)); c.height = Math.max(4, Math.round(h)); return c; }
const sz = (n) => Math.max(32, Math.round(n * TEX.scale));
export function toTex(c, { srgb = true, repeat = true, aniso = true, mip = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso ? TEX.aniso : 1;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  t.needsUpdate = true;
  return t;
}
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
const rgbOf = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

// ---------- tileable noise fields ----------
function lattice(cells, seed) {
  const r = mulberry(seed), a = new Float32Array(cells * cells);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return a;
}
export function noiseField(w, h, cellsX, cellsY, oct, seed, gain = 0.5) {
  const out = new Float32Array(w * h);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const cx = cellsX << o, cy = cellsY << o;
    const L = lattice(Math.max(cx, cy), seed + o * 101), N = Math.max(cx, cy);
    for (let y = 0; y < h; y++) {
      const fy = (y / h) * cy, yi = Math.floor(fy), ty = fy - yi, sy = ty * ty * (3 - 2 * ty);
      const y0 = (yi % cy) * N, y1 = ((yi + 1) % cy) * N;
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * cx, xi = Math.floor(fx), tx = fx - xi, sx = tx * tx * (3 - 2 * tx);
        const x0 = xi % cx, x1 = (xi + 1) % cx;
        const a = L[y0 + x0], b = L[y0 + x1], c = L[y1 + x0], d = L[y1 + x1];
        out[y * w + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
// normal map canvas from a height field (wraps)
export function normalFromHeight(hf, w, h, strength = 2) {
  const c = cv(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xl = (x - 1 + w) % w, xr = (x + 1) % w, yu = (y - 1 + h) % h, yd = (y + 1) % h;
    const dx = (hf[y * w + xr] - hf[y * w + xl]) * strength, dy = (hf[yd * w + x] - hf[yu * w + x]) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------- road ----------
// u across the full width (0 left edge .. 1 right edge), v along: one tile = 24 m
export function roadTextures(env, wet = 0) {
  const key = `road:${env.road.col}:${env.road.line}:${env.road.edge}:${wet}`;
  return cached(key, () => {
    const W = sz(1024), H = sz(2048), seed = hashStr(key);
    const r = mulberry(seed);
    const grain = noiseField(W, H, 64, 128, 3, seed, 0.6);
    const big = noiseField(W, H, 6, 12, 3, seed + 7, 0.55);
    const hf = new Float32Array(W * H);
    const col = cv(W, H), cx = col.getContext('2d'), ci = cx.createImageData(W, H), cd = ci.data;
    const rough = cv(W, H), rx = rough.getContext('2d'), ri = rx.createImageData(W, H), rd = ri.data;
    const [br, bg, bb] = rgbOf(env.road.col);
    const lanes = 3;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, u = x / W;
      let g = grain[i], b2 = big[i];
      // stones: bright and dark speckles
      const sp = r();
      let stone = sp > 0.985 ? 0.22 : sp < 0.012 ? -0.18 : 0;
      // tyre wear: two bands per lane
      const lu = (u * lanes) % 1;
      const wear = Math.exp(-(((lu - 0.3) / 0.07) ** 2)) + Math.exp(-(((lu - 0.7) / 0.07) ** 2));
      let v = 1 + (g - 0.5) * 0.28 + (b2 - 0.5) * 0.22 + stone - wear * 0.07;
      hf[i] = g * 0.8 + stone * 1.5;
      cd[i * 4] = clamp(br * v, 0, 255); cd[i * 4 + 1] = clamp(bg * v, 0, 255); cd[i * 4 + 2] = clamp(bb * v * 1.02, 0, 255); cd[i * 4 + 3] = 255;
      let ro = 0.84 + (g - 0.5) * 0.18 - wear * 0.12 - (wet ? 0.4 * wet : 0);
      if (wet) { const pud = smoothPud(b2, grain[(i * 7) % grain.length]); ro -= pud * 0.55 * wet; cd[i * 4] *= 1 - pud * 0.25; cd[i * 4 + 1] *= 1 - pud * 0.25; cd[i * 4 + 2] *= 1 - pud * 0.2; }
      const rv = clamp(ro, 0.04, 1) * 255; rd[i * 4] = rv; rd[i * 4 + 1] = rv; rd[i * 4 + 2] = rv; rd[i * 4 + 3] = 255;
    }
    cx.putImageData(ci, 0, 0); rx.putImageData(ri, 0, 0);
    // repairs and oil
    for (let k = 0; k < 7; k++) {
      cx.globalAlpha = 0.18; cx.fillStyle = r() < 0.5 ? '#000' : '#888';
      const pw = W * (0.08 + r() * 0.2), ph = H * (0.04 + r() * 0.12);
      cx.fillRect(r() * W, r() * H, pw, ph);
    }
    for (let k = 0; k < 14; k++) {
      const lane = Math.floor(r() * lanes), x = (lane + 0.5) / lanes * W + (r() - 0.5) * 40, y = r() * H;
      const g2 = cx.createRadialGradient(x, y, 0, x, y, 30 + r() * 50);
      g2.addColorStop(0, 'rgba(0,0,0,0.35)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
      cx.globalAlpha = 1; cx.fillStyle = g2; cx.fillRect(x - 90, y - 90, 180, 180);
      const g3 = rx.createRadialGradient(x, y, 0, x, y, 30);
      g3.addColorStop(0, 'rgba(40,40,40,0.8)'); g3.addColorStop(1, 'rgba(40,40,40,0)');
      rx.fillStyle = g3; rx.fillRect(x - 40, y - 40, 80, 80);
    }
    // cracks
    cx.globalAlpha = 0.55; cx.strokeStyle = '#0b0b0b'; cx.lineWidth = Math.max(1, W / 700);
    for (let k = 0; k < 10; k++) {
      let x = r() * W, y = r() * H, a = r() * 6.28; cx.beginPath(); cx.moveTo(x, y);
      for (let s = 0; s < 30; s++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * W / 120; y += Math.sin(a) * W / 120; cx.lineTo(x, y); }
      cx.stroke();
    }
    cx.globalAlpha = 1;
    // markings (also raise the height field and lower roughness)
    const paint = (x0, x1, y0, y1, color) => {
      cx.fillStyle = color; cx.globalAlpha = 0.92; cx.fillRect(x0, y0, x1 - x0, y1 - y0);
      rx.fillStyle = '#7a7a7a'; rx.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (let y = Math.max(0, y0 | 0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(W, x1); x++) hf[y * W + x] += 0.6;
    };
    const lw = W * 0.0085;
    paint(W * 0.028, W * 0.028 + lw, 0, H, hex(env.road.edge));
    paint(W * 0.972 - lw, W * 0.972, 0, H, hex(env.road.edge));
    for (let l = 1; l < lanes; l++) {
      const x = W * l / lanes - lw / 2;
      for (let k = 0; k < 3; k++) { const y0 = H * (k / 3), y1 = y0 + H * (3 / 24); paint(x, x + lw, y0, y1, hex(env.road.line)); }
    }
    // worn paint
    cx.globalAlpha = 1;
    const wornImg = cx.getImageData(0, 0, W, H), wd = wornImg.data;
    for (let i = 0; i < W * H; i++) { if (grain[i] > 0.62) { const k = (grain[i] - 0.62) * 1.2; wd[i * 4] = wd[i * 4] * (1 - k) + br * k; wd[i * 4 + 1] = wd[i * 4 + 1] * (1 - k) + bg * k; wd[i * 4 + 2] = wd[i * 4 + 2] * (1 - k) + bb * k; } }
    cx.putImageData(wornImg, 0, 0);
    const nrm = normalFromHeight(hf, W, H, 1.6);
    const map = toTex(col), roughness = toTex(rough, { srgb: false }), normal = toTex(nrm, { srgb: false });
    return { map, roughness, normal };
  });
}
function smoothPud(a, b) { const v = a * 0.7 + b * 0.3; return clamp((v - 0.56) * 6, 0, 1); }

// ---------- ground detail ----------
export function groundDetail(kind = 'generic') {
  return cached('ground:' + kind, () => {
    const W = sz(512), seed = hashStr(kind);
    const f = noiseField(W, W, 8, 8, 5, seed, 0.55), f2 = noiseField(W, W, 32, 32, 2, seed + 3, 0.5);
    const c = cv(W, W), x = c.getContext('2d'), img = x.createImageData(W, W), d = img.data, hf = new Float32Array(W * W);
    for (let i = 0; i < W * W; i++) {
      let v = 0.72 + (f[i] - 0.5) * 0.5 + (f2[i] - 0.5) * 0.25;
      if (kind === 'sand') v = 0.85 + Math.sin((i % W) / W * 40 + f[i] * 12) * 0.04 + (f2[i] - 0.5) * 0.1;
      if (kind === 'snow') v = 0.94 + (f[i] - 0.5) * 0.12;
      hf[i] = f[i] + f2[i] * 0.4;
      const b = clamp(v, 0, 1) * 255; d[i * 4] = b; d[i * 4 + 1] = b; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return { map: toTex(c), normal: toTex(normalFromHeight(hf, W, W, kind === 'snow' ? 1.2 : 3), { srgb: false }) };
  });
}

// ---------- facades: one tile = 4 window columns x 4 floors ----------
export function facade(style) {
  return cached('facade:' + style, () => {
    const W = sz(512), H = sz(512), r = mulberry(hashStr(style));
    const col = cv(W, H), c = col.getContext('2d');
    const em = cv(W, H), e = em.getContext('2d');
    const ro = cv(W, H), o = ro.getContext('2d');
    e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
    const cw = W / 4, fh = H / 4;
    const lit = (x, y, w, h, p = 0.35) => {
      if (r() > p) return;
      const warm = r() < 0.7;
      e.fillStyle = warm ? `rgb(${230 + r() * 25},${170 + r() * 50},${90 + r() * 50})` : `rgb(${150 + r() * 60},${190 + r() * 50},255)`;
      e.globalAlpha = 0.5 + r() * 0.5; e.fillRect(x, y, w, h); e.globalAlpha = 1;
    };
    if (style === 'glass') {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5f8ea8'); g.addColorStop(0.5, '#2f5266'); g.addColorStop(1, '#3d6a80');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      o.fillStyle = '#141414'; o.fillRect(0, 0, W, H);
      c.fillStyle = '#c9d2d8'; o.fillStyle = '#8a8a8a';
      for (let i = 0; i <= 4; i++) { c.fillRect(i * cw - 3, 0, 6, H); o.fillRect(i * cw - 3, 0, 6, H); }
      for (let j = 0; j <= 4; j++) { c.fillRect(0, j * fh - 4, W, 8); o.fillRect(0, j * fh - 4, W, 8); }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = `rgba(255,255,255,${r() * 0.08})`; c.fillRect(i * cw + 3, j * fh + 4, cw - 6, fh - 8); lit(i * cw + 3, j * fh + 4, cw - 6, fh - 8, 0.3); }
    } else if (style === 'office' || style === 'neon') {
      const dark = style === 'neon';
      c.fillStyle = dark ? '#2a2a33' : '#b9b5ac'; c.fillRect(0, 0, W, H);
      o.fillStyle = '#d0d0d0'; o.fillRect(0, 0, W, H);
      for (let j = 0; j < 4; j++) {
        const y = j * fh + fh * 0.32, h = fh * 0.5;
        c.fillStyle = dark ? '#0d1018' : '#2b3a45'; c.fillRect(0, y, W, h); o.fillStyle = '#1a1a1a'; o.fillRect(0, y, W, h);
        for (let i = 0; i < 8; i++) { c.fillStyle = dark ? '#3a3a46' : '#9d988f'; c.fillRect(i * W / 8 - 2, y, 4, h); lit(i * W / 8 + 2, y + 2, W / 8 - 4, h - 4, dark ? 0.6 : 0.35); }
      }
    } else if (style === 'brick') {
      c.fillStyle = '#8a4b36'; c.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < W; x += 16) { c.fillStyle = `rgb(${120 + r() * 40},${60 + r() * 20},${45 + r() * 15})`; c.fillRect(x + 1, y + 1, 14, 6); }
      o.fillStyle = '#e0e0e0'; o.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const x = i * cw + cw * 0.25, y = j * fh + fh * 0.22, w = cw * 0.5, h = fh * 0.58;
        c.fillStyle = '#e9e2d4'; c.fillRect(x - 4, y - 4, w + 8, h + 8); c.fillStyle = '#1c232a'; c.fillRect(x, y, w, h);
        o.fillStyle = '#1e1e1e'; o.fillRect(x, y, w, h); lit(x, y, w, h);
      }
    } else if (style === 'villa') {
      c.fillStyle = '#f1ebe0'; c.fillRect(0, 0, W, H);
      const n = noiseField(64, 64, 4, 4, 3, 5);
      for (let i = 0; i < 64 * 64; i++) { c.fillStyle = `rgba(120,100,70,${n[i] * 0.12})`; c.fillRect((i % 64) * W / 64, Math.floor(i / 64) * H / 64, W / 64 + 1, H / 64 + 1); }
      o.fillStyle = '#e6e6e6'; o.fillRect(0, 0, W, H);
      const shutter = ['#2f6f6a', '#3b5f8a', '#6a8a3a', '#7a4a2a'][Math.floor(r() * 4)];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const x = i * cw + cw * 0.3, y = j * fh + fh * 0.2, w = cw * 0.4, h = fh * 0.6;
        c.fillStyle = '#20262c'; c.fillRect(x, y, w, h); o.fillStyle = '#202020'; o.fillRect(x, y, w, h);
        c.fillStyle = shutter; c.fillRect(x - w * 0.42, y, w * 0.38, h); c.fillRect(x + w * 1.04, y, w * 0.38, h);
        c.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 8; k++) { c.fillRect(x - w * 0.42, y + k * h / 8, w * 0.38, 2); c.fillRect(x + w * 1.04, y + k * h / 8, w * 0.38, 2); }
        lit(x, y, w, h, 0.4);
      }
    } else if (style === 'industrial') {
      c.fillStyle = '#7d8288'; c.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 12) { const g = c.createLinearGradient(x, 0, x + 12, 0); g.addColorStop(0, '#5e6369'); g.addColorStop(0.5, '#a3a8ae'); g.addColorStop(1, '#5e6369'); c.fillStyle = g; c.fillRect(x, 0, 12, H); }
      for (let k = 0; k < 20; k++) { c.fillStyle = `rgba(110,60,30,${0.05 + r() * 0.12})`; c.fillRect(r() * W, r() * H * 0.5, 6 + r() * 20, H * (0.2 + r() * 0.5)); }
      o.fillStyle = '#7a7a7a'; o.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i += 2) { const x = i * cw + cw * 0.2, y = fh * 0.3, w = cw * 1.6, h = fh * 0.35; c.fillStyle = '#28323a'; c.fillRect(x, y, w, h); lit(x, y, w, h, 0.7); }
    } else if (style === 'chalet') {
      c.fillStyle = '#6b4a2e'; c.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 10) { c.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.15})`; c.fillRect(0, y, W, 2); }
      o.fillStyle = '#dddddd'; o.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * cw + cw * 0.3, y = j * fh + fh * 0.25, w = cw * 0.4, h = fh * 0.5; c.fillStyle = '#f0ece2'; c.fillRect(x - 5, y - 5, w + 10, h + 10); c.fillStyle = '#1e242a'; c.fillRect(x, y, w, h); o.fillStyle = '#222'; o.fillRect(x, y, w, h); lit(x, y, w, h, 0.5); c.fillStyle = '#b8462e'; c.fillRect(x - 5, y + h + 5, w + 10, 8); }
    } else if (style === 'stone') {
      c.fillStyle = '#8c877c'; c.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 24) for (let x = (y / 24) % 2 ? -20 : 0; x < W; x += 40) { const v = 110 + r() * 50; c.fillStyle = `rgb(${v},${v - 4},${v - 12})`; c.fillRect(x + 2, y + 2, 36, 20); }
      o.fillStyle = '#e8e8e8'; o.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i += 2) for (let j = 1; j < 4; j += 2) { const x = i * cw + cw * 0.4, y = j * fh, w = cw * 0.2, h = fh * 0.6; c.fillStyle = '#15181c'; c.fillRect(x, y, w, h); lit(x, y, w, h, 0.4); }
    } else if (style === 'hut') {
      c.fillStyle = '#9a7650'; c.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 9) { c.fillStyle = `rgba(0,0,0,${0.12 + r() * 0.2})`; c.fillRect(x, 0, 2, H); }
      o.fillStyle = '#e0e0e0'; o.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i += 2) { const x = i * cw + cw * 0.5, y = fh * 1.2, w = cw * 0.6, h = fh * 0.6; c.fillStyle = '#20242a'; c.fillRect(x, y, w, h); lit(x, y, w, h, 0.6); }
    }
    return { map: toTex(col), emissive: toTex(em), rough: toTex(ro, { srgb: false }) };
  });
}

// roof: gravel with a few vents
export function roofTex() {
  return cached('roof', () => {
    const W = sz(256), f = noiseField(W, W, 16, 16, 3, 9);
    const c = cv(W, W), x = c.getContext('2d'), img = x.createImageData(W, W), d = img.data;
    for (let i = 0; i < W * W; i++) { const v = 90 + f[i] * 60; d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v * 1.02; d[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0);
    return toTex(c);
  });
}

// ---------- barriers, curbs, ramps ----------
export function barrierTex(kind) {
  return cached('barrier:' + kind, () => {
    const W = sz(512), H = sz(128), r = mulberry(hashStr(kind));
    const c = cv(W, H), x = c.getContext('2d');
    const f = noiseField(W, H, 16, 4, 4, hashStr(kind));
    const img = x.createImageData(W, H), d = img.data;
    let base = [170, 170, 165];
    if (kind === 'stone') base = [214, 196, 160];
    if (kind === 'drystone') base = [128, 126, 118];
    if (kind === 'wood') base = [140, 100, 64];
    if (kind === 'guardrail') base = [196, 202, 208];
    for (let i = 0; i < W * H; i++) {
      const y = Math.floor(i / W);
      let v = 0.85 + (f[i] - 0.5) * 0.35;
      if (kind === 'concrete') v *= 1 - Math.max(0, (y / H - 0.6)) * 0.6; // grime at the bottom
      d[i * 4] = clamp(base[0] * v, 0, 255); d[i * 4 + 1] = clamp(base[1] * v, 0, 255); d[i * 4 + 2] = clamp(base[2] * v, 0, 255); d[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    if (kind === 'concrete') { x.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < 4; k++) x.fillRect(k * W / 4, 0, 2, H); }
    if (kind === 'stone' || kind === 'drystone') {
      for (let y = 0; y < H; y += kind === 'stone' ? 32 : 18) for (let xx = 0; xx < W; xx += kind === 'stone' ? 64 : 22 + r() * 18) { x.strokeStyle = 'rgba(40,30,20,0.55)'; x.lineWidth = 2; x.strokeRect(xx, y, kind === 'stone' ? 64 : 24 + r() * 14, kind === 'stone' ? 32 : 18); }
    }
    if (kind === 'wood') for (let y = 0; y < H; y += H / 4) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, y, W, 3); }
    if (kind === 'guardrail') { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(0.35, 'rgba(0,0,0,0.1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(0.65, 'rgba(0,0,0,0.15)'); g.addColorStop(1, 'rgba(255,255,255,0.3)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    return toTex(c);
  });
}
export function curbTex(kind) {
  return cached('curb:' + kind, () => {
    const c = cv(256, 32), x = c.getContext('2d');
    const [a, b] = kind === 'yellowblack' ? ['#f2c300', '#151515'] : kind === 'grey' ? ['#9a9a9a', '#7a7a7a'] : ['#d42a20', '#f4f4f4'];
    for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * 64, 0, 64, 32); }
    return toTex(c);
  });
}
export function chevronTex() {
  return cached('chevron', () => {
    const W = sz(256), H = sz(512), c = cv(W, H), x = c.getContext('2d');
    x.fillStyle = '#16161a'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffc21a';
    for (let k = 0; k < 4; k++) {
      const y = k * H / 4 + H / 8;
      x.beginPath(); x.moveTo(W * 0.1, y + H * 0.08); x.lineTo(W * 0.5, y - H * 0.04); x.lineTo(W * 0.9, y + H * 0.08); x.lineTo(W * 0.9, y + H * 0.14); x.lineTo(W * 0.5, y + H * 0.02); x.lineTo(W * 0.1, y + H * 0.14); x.closePath(); x.fill();
    }
    x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, W * 0.04, H); x.fillRect(W * 0.96, 0, W * 0.04, H);
    return toTex(c);
  });
}
export function stripeTex(a = '#ffc21a', b = '#141414') {
  return cached('stripe:' + a + b, () => {
    const c = cv(128, 128), x = c.getContext('2d');
    x.fillStyle = b; x.fillRect(0, 0, 128, 128); x.fillStyle = a;
    for (let k = -2; k < 4; k++) { x.beginPath(); x.moveTo(k * 64, 0); x.lineTo(k * 64 + 32, 0); x.lineTo(k * 64 + 160, 128); x.lineTo(k * 64 + 128, 128); x.closePath(); x.fill(); }
    return toTex(c);
  });
}
export function checkerTex() {
  return cached('checker', () => {
    const c = cv(256, 64), x = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; x.fillRect(i * 16, j * 16, 16, 16); }
    return toTex(c);
  });
}
// banner over the start: text on a dark panel (emissive-friendly)
export function bannerTex(text, accent = '#ff3b1f') {
  return cached('banner:' + text + accent, () => {
    const c = cv(1024, 160), x = c.getContext('2d');
    x.fillStyle = '#0d0f14'; x.fillRect(0, 0, 1024, 160);
    x.fillStyle = accent; x.fillRect(0, 0, 1024, 10); x.fillRect(0, 150, 1024, 10);
    x.font = 'italic 900 104px "Saira", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ffffff'; x.fillText(text, 512, 84);
    return toTex(c, { repeat: false });
  });
}

// ---------- signs, billboards, neon ----------
const ADS = [
  ['OVERDRIVE', 'ENERGY', '#ff3b1f', '#111'], ['KAZUMA', 'MOTORS', '#ffffff', '#c4161c'], ['NORDVIK', 'ELECTRIC', '#0b1f2e', '#7fd6ff'],
  ['VELOCITA', 'REIFEN', '#ffd23a', '#141414'], ['TURBO', 'COLA', '#ffffff', '#d4202c'], ['AUREX', 'HYPERCARS', '#d9b45a', '#0e0e10'],
  ['LUMEN', 'MOBILITY', '#ffffff', '#2456ff'], ['HALDEN', 'GRAND TOURING', '#e8dcc0', '#1a3a2a'], ['STRALE', 'CORSE', '#ffffff', '#b8121a'],
  ['ZEPHYR', 'AIRLINES', '#1a2a4a', '#f2f2f2'], ['BRENNAN', 'V8 POWER', '#ffffff', '#1d3557'], ['ORION', 'MOTORSPORT', '#00e1ff', '#0b0b14'],
];
export function adTex(i) {
  return cached('ad:' + i, () => {
    const [a, b, fg, bg] = ADS[i % ADS.length];
    const c = cv(512, 256), x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 512, 256);
    const g = x.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.25)'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = fg; x.textAlign = 'center';
    x.font = 'italic 900 92px "Saira", "Arial Black", sans-serif'; x.fillText(a, 256, 128);
    x.font = '700 40px "Saira", "Arial", sans-serif'; x.fillText(b, 256, 190);
    x.fillRect(96, 210, 320, 6);
    return toTex(c, { repeat: false });
  });
}
export const AD_COUNT = ADS.length;
const NEON = [['RAMEN', '#ff2f6d'], ['HOTEL', '#38e8ff'], ['24H', '#ffe23a'], ['BAR', '#ff4fd8'], ['夜市', '#ff3b3b'], ['速', '#3bff9a'], ['CYBER', '#8a5bff'], ['NOODLE', '#ff9a2e'], ['龍', '#ff2f2f'], ['KARAOKE', '#38ffd5'], ['ARCADE', '#ff6b2c'], ['光', '#7fd6ff']];
export function neonTex(i) {
  return cached('neon:' + i, () => {
    const [t, col] = NEON[i % NEON.length];
    const c = cv(512, 192), x = c.getContext('2d');
    x.fillStyle = '#050508'; x.fillRect(0, 0, 512, 192);
    x.font = (t.length <= 2 ? '900 150px' : 'italic 900 110px') + ' "Saira", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = col; x.shadowBlur = 30; x.fillStyle = col; x.fillText(t, 256, 100);
    x.shadowBlur = 8; x.fillStyle = '#ffffff'; x.globalAlpha = 0.7; x.fillText(t, 256, 100); x.globalAlpha = 1;
    x.strokeStyle = col; x.lineWidth = 6; x.shadowBlur = 20; x.strokeRect(10, 10, 492, 172);
    return toTex(c, { repeat: false });
  });
}
export const NEON_COUNT = NEON.length;

// ---------- sky, water, particles ----------
export function cloudTex(seed = 1, cover = 0.5) {
  return cached('cloud:' + seed + ':' + cover, () => {
    const W = sz(1024), f = noiseField(W, W, 4, 4, 6, seed, 0.55);
    const c = cv(W, W), x = c.getContext('2d'), img = x.createImageData(W, W), d = img.data;
    for (let i = 0; i < W * W; i++) {
      const a = clamp((f[i] - (1 - cover) * 0.75 - 0.15) * 3.2, 0, 1);
      const v = 235 - a * 40; d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v + 6; d[i * 4 + 3] = a * 255;
    }
    x.putImageData(img, 0, 0);
    return toTex(c);
  });
}
export function waterNormal() {
  return cached('waterN', () => {
    const W = sz(512), f = noiseField(W, W, 8, 8, 5, 77, 0.55);
    return toTex(normalFromHeight(f, W, W, 6), { srgb: false });
  });
}
export function flakeNormal() {
  // metallic flakes for the paint
  return cached('flake', () => {
    const W = 256, r = mulberry(31), c = cv(W, W), x = c.getContext('2d'), img = x.createImageData(W, W), d = img.data;
    for (let i = 0; i < W * W; i++) { const a = r() * 6.28, s = r() * 0.5; d[i * 4] = (Math.cos(a) * s * 0.5 + 0.5) * 255; d[i * 4 + 1] = (Math.sin(a) * s * 0.5 + 0.5) * 255; d[i * 4 + 2] = 255; d[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0);
    return toTex(c, { srgb: false });
  });
}
export function particleTex(kind) {
  return cached('p:' + kind, () => {
    const W = 128, c = cv(W, W), x = c.getContext('2d');
    if (kind === 'smoke') {
      const f = noiseField(W, W, 4, 4, 4, 3);
      const img = x.createImageData(W, W), d = img.data;
      for (let yy = 0; yy < W; yy++) for (let xx = 0; xx < W; xx++) { const i = yy * W + xx; const r = Math.hypot(xx - W / 2, yy - W / 2) / (W / 2); const a = clamp((1 - r) * 1.4, 0, 1) ** 1.5 * (0.55 + f[i] * 0.6); d[i * 4] = 255; d[i * 4 + 1] = 255; d[i * 4 + 2] = 255; d[i * 4 + 3] = clamp(a, 0, 1) * 255; }
      x.putImageData(img, 0, 0);
    } else if (kind === 'glow') {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.6)'); g.addColorStop(0.5, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, W);
    } else if (kind === 'flare') {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,0.7)'); g.addColorStop(0.4, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, W);
      x.globalCompositeOperation = 'lighter';
      const s = x.createLinearGradient(0, 64, 128, 64); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,255,255,0.8)'); s.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = s; x.fillRect(0, 62, 128, 4);
    } else if (kind === 'spark') {
      const g = x.createLinearGradient(0, 0, 0, W); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(W * 0.4, 0, W * 0.2, W);
    } else if (kind === 'rain') {
      const g = x.createLinearGradient(0, 0, 0, W); g.addColorStop(0, 'rgba(200,220,255,0)'); g.addColorStop(1, 'rgba(200,220,255,0.7)');
      x.fillStyle = g; x.fillRect(W * 0.47, 0, W * 0.06, W);
    } else if (kind === 'flake') {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, W);
    } else if (kind === 'blob') {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, W);
    } else if (kind === 'ring') {
      x.strokeStyle = 'white'; x.lineWidth = 10; x.shadowColor = 'white'; x.shadowBlur = 16; x.beginPath(); x.arc(64, 64, 50, 0, 6.283); x.stroke();
    } else if (kind === 'pool') {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, W);
    }
    return toTex(c, { repeat: false });
  });
}

// ---------- car parts ----------
export function carbonTex() {
  return cached('carbon', () => {
    const W = 256, c = cv(W, W), x = c.getContext('2d');
    x.fillStyle = '#0c0c0e'; x.fillRect(0, 0, W, W);
    const s = 16;
    for (let i = 0; i < W / s; i++) for (let j = 0; j < W / s; j++) {
      const horiz = (i + j) % 2 === 0;
      const g = horiz ? x.createLinearGradient(i * s, 0, i * s + s, 0) : x.createLinearGradient(0, j * s, 0, j * s + s);
      g.addColorStop(0, '#16161a'); g.addColorStop(0.5, '#3a3b42'); g.addColorStop(1, '#16161a');
      x.fillStyle = g; x.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
    }
    return toTex(c);
  });
}
// tyre: u around, v across the profile (0 inner sidewall .. 1 outer sidewall)
export function tyreTex() {
  return cached('tyre', () => {
    const W = sz(1024), H = 128, c = cv(W, H), x = c.getContext('2d');
    x.fillStyle = '#18181a'; x.fillRect(0, 0, W, H);
    // tread grooves in the middle band
    x.fillStyle = '#0c0c0d';
    for (let k = 0; k < 3; k++) x.fillRect(0, H * (0.38 + k * 0.12), W, 3);
    for (let i = 0; i < 96; i++) { const px = i * W / 96; x.fillRect(px, H * 0.34, 2, H * 0.32); }
    // lettering on the outer sidewall
    x.font = '700 22px "Saira", "Arial", sans-serif'; x.fillStyle = '#e8e8e8'; x.textBaseline = 'middle';
    for (let k = 0; k < 4; k++) { x.fillText('OVERDRIVE  ·  HYPER SLICK  ·  305/30 R21', k * W / 4 + 10, H * 0.86); }
    x.globalAlpha = 0.5; x.fillStyle = '#d02a20'; for (let k = 0; k < 4; k++) x.fillRect(k * W / 4 + 10, H * 0.94, W / 6, 2);
    return toTex(c);
  });
}
export function discTex() {
  return cached('disc', () => {
    const W = 256, c = cv(W, W), x = c.getContext('2d');
    const g = x.createRadialGradient(128, 128, 30, 128, 128, 128); g.addColorStop(0, '#555'); g.addColorStop(0.5, '#8d8f94'); g.addColorStop(0.95, '#6d6f74'); g.addColorStop(1, '#333');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
    x.fillStyle = '#1a1a1a';
    for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283 + ring * 0.12, rr = 62 + ring * 18; x.beginPath(); x.arc(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr, 3.2, 0, 6.283); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 120; k++) { x.beginPath(); x.arc(128, 128, 50 + Math.random() * 70, 0, 6.283); x.stroke(); }
    x.fillStyle = '#2a2a2a'; x.beginPath(); x.arc(128, 128, 44, 0, 6.283); x.fill();
    return toTex(c, { repeat: false });
  });
}
export function grilleTex() {
  return cached('grille', () => {
    const W = 128, c = cv(W, W), x = c.getContext('2d');
    x.fillStyle = '#050506'; x.fillRect(0, 0, W, W);
    x.strokeStyle = '#3a3b40'; x.lineWidth = 2;
    const s = 12;
    for (let j = 0; j < W / s + 1; j++) for (let i = 0; i < W / s + 1; i++) {
      const cx = i * s + (j % 2 ? s / 2 : 0), cy = j * s * 0.87;
      x.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.52; x.lineTo(cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55); } x.closePath(); x.stroke();
    }
    return toTex(c);
  });
}
export function plateTex(text) {
  return cached('plate:' + text, () => {
    const c = cv(256, 56), x = c.getContext('2d');
    x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 256, 56); x.strokeStyle = '#111'; x.lineWidth = 4; x.strokeRect(2, 2, 252, 52);
    x.fillStyle = '#1d3fa8'; x.fillRect(4, 4, 22, 48);
    x.fillStyle = '#111'; x.font = '700 38px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 140, 30);
    return toTex(c, { repeat: false });
  });
}
export function emblemTex(letter, color) {
  return cached('emblem:' + letter + color, () => {
    const c = cv(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 50, 10, 64, 64, 64); g.addColorStop(0, '#f8f8f8'); g.addColorStop(1, '#9a9a9a');
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, 6.283); x.fill();
    x.fillStyle = color; x.beginPath(); x.arc(64, 64, 52, 0, 6.283); x.fill();
    x.fillStyle = '#fff'; x.font = 'italic 900 70px "Saira", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(letter, 64, 70);
    return toTex(c, { repeat: false });
  });
}
// LED pattern for light clusters (emissive)
export function ledTex(kind) {
  return cached('led:' + kind, () => {
    const c = cv(256, 64), x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 256, 64);
    if (kind === 'strip') { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 16, 256, 32); }
    else { for (let i = 0; i < 8; i++) { const g = x.createRadialGradient(16 + i * 32, 32, 0, 16 + i * 32, 32, 14); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(i * 32, 16, 32, 32); } }
    return toTex(c, { repeat: false });
  });
}

// ---------- liveries: u along the car (0 rear .. 1 front), v around (0 bottom centre, 0.5 roof) ----------
export function liveryTex(p) {
  const key = 'liv:' + JSON.stringify(p);
  return cached(key, () => {
    const W = sz(1024), H = sz(512), c = cv(W, H), x = c.getContext('2d');
    x.fillStyle = p.color; x.fillRect(0, 0, W, H);
    const acc = p.accent || '#111';
    const design = p.design || 0;
    // two-tone lower body (v near 0 and 1 = underside/sills)
    if (p.twoTone) { x.fillStyle = p.twoTone; x.fillRect(0, 0, W, H * 0.16); x.fillRect(0, H * 0.84, W, H * 0.16); }
    if (design === 1) { // twin racing stripes over the roof
      x.fillStyle = acc; x.fillRect(0, H * 0.455, W, H * 0.03); x.fillRect(0, H * 0.515, W, H * 0.03);
    } else if (design === 2) { // side sweep
      x.fillStyle = acc;
      for (const y of [H * 0.27, H * 0.73]) { x.beginPath(); x.moveTo(W * 0.05, y - H * 0.012); x.lineTo(W * 0.9, y - H * 0.05); x.lineTo(W * 0.9, y - H * 0.03); x.lineTo(W * 0.05, y + H * 0.02); x.closePath(); x.fill(); }
    } else if (design === 3) { // centre stripe + side number
      x.fillStyle = acc; x.fillRect(0, H * 0.47, W, H * 0.06);
      x.fillStyle = '#fff'; for (const y of [H * 0.29, H * 0.71]) { x.beginPath(); x.arc(W * 0.48, y, H * 0.075, 0, 6.283); x.fill(); }
      x.fillStyle = '#111'; x.font = `900 ${Math.round(H * 0.11)}px "Saira", "Arial Black", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const y of [H * 0.29, H * 0.71]) { x.save(); x.translate(W * 0.48, y); x.scale(1, y < H / 2 ? -1 : 1); x.fillText(String(p.number || 7), 0, H * 0.005); x.restore(); }
    } else if (design === 4) { // geometric camo
      const r = mulberry(hashStr(p.color + acc));
      for (let k = 0; k < 60; k++) { x.fillStyle = r() < 0.5 ? acc : (p.accent2 || '#ffffff'); x.globalAlpha = 0.85; x.beginPath(); const cx = r() * W, cy = r() * H, s = 20 + r() * 70; x.moveTo(cx, cy); x.lineTo(cx + s, cy + s * 0.3); x.lineTo(cx + s * 0.4, cy + s); x.closePath(); x.fill(); }
      x.globalAlpha = 1;
    } else if (design === 5) { // police
      x.fillStyle = '#f4f6f8'; x.fillRect(0, H * 0.18, W, H * 0.64);
      x.fillStyle = acc; x.fillRect(0, H * 0.22, W, H * 0.06); x.fillRect(0, H * 0.72, W, H * 0.06);
      x.fillStyle = '#1b2a6b'; x.font = `900 ${Math.round(H * 0.07)}px "Saira", "Arial Black", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const y of [H * 0.33, H * 0.67]) { x.save(); x.translate(W * 0.5, y); x.scale(1, y < H / 2 ? -1 : 1); x.fillText('POLIZEI', 0, 0); x.restore(); }
      // checker band
      for (let i = 0; i < 40; i++) for (const y of [H * 0.4, H * 0.58]) { x.fillStyle = i % 2 ? '#1b2a6b' : '#f4f6f8'; x.fillRect(i * W / 40, y, W / 40, H * 0.02); }
    } else if (design === 6) { // fade
      const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, acc); g.addColorStop(0.55, p.color); g.addColorStop(1, p.color);
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    if (p.infected) { x.fillStyle = 'rgba(80,255,120,0.25)'; x.fillRect(0, 0, W, H); }
    return toTex(c, { repeat: false });
  });
}
