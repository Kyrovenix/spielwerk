// GIF decoder (GIF87a and GIF89a): all frames as full RGBA pictures, with transparency, interlacing
// and the three disposal methods. Pure JavaScript, runs in the worker (gif/worker.js) and in Node.
// Limits protect the memory: too many frames or too many pixels stop the decoding with an error.

export class GifError extends Error {}

function readLzw(minCodeSize, data, pixelCount, out) {
  const MAX = 4096;
  const prefix = new Int16Array(MAX), suffix = new Uint8Array(MAX), stack = new Uint8Array(MAX + 1);
  const clear = 1 << minCodeSize, eoi = clear + 1;
  let codeSize = minCodeSize + 1, codeMask = (1 << codeSize) - 1, avail = clear + 2, oldCode = -1, first = 0;
  for (let c = 0; c < clear; c++) { prefix[c] = 0; suffix[c] = c; }
  let datum = 0, bits = 0, pi = 0, top = 0, i = 0;
  const n = data.length;
  while (pi < pixelCount) {
    if (top === 0) {
      while (bits < codeSize) {
        if (i >= n) { // the data ended early: keep what was decoded
          while (pi < pixelCount) out[pi++] = 0;
          return;
        }
        datum |= data[i++] << bits; bits += 8;
      }
      let code = datum & codeMask;
      datum >>= codeSize; bits -= codeSize;
      if (code === clear) { codeSize = minCodeSize + 1; codeMask = (1 << codeSize) - 1; avail = clear + 2; oldCode = -1; continue; }
      if (code === eoi) break;
      if (oldCode === -1) { stack[top++] = suffix[code]; oldCode = code; first = code; continue; }
      const inCode = code;
      if (code >= avail) { stack[top++] = first; code = oldCode; }
      while (code >= clear) {
        if (top >= MAX) throw new GifError('lzw');
        stack[top++] = suffix[code]; code = prefix[code];
      }
      first = suffix[code];
      stack[top++] = first;
      if (avail < MAX) {
        prefix[avail] = oldCode; suffix[avail] = first; avail++;
        if ((avail & codeMask) === 0 && avail < MAX) { codeSize++; codeMask += avail; }
      }
      oldCode = inCode;
    }
    top--;
    out[pi++] = stack[top];
  }
  while (pi < pixelCount) out[pi++] = 0;
}

// bytes: Uint8Array. opts: { maxFrames, maxPixels } -> { w, h, frames: [{ rgba, delay }], loops }
export function decodeGif(bytes, { maxFrames = 150, maxPixels = 4096 * 4096, maxTotal = 60e6 } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let p = 0;
  const u8 = () => { if (p >= b.length) throw new GifError('truncated'); return b[p++]; };
  const u16 = () => { const v = b[p] | (b[p + 1] << 8); p += 2; if (p > b.length) throw new GifError('truncated'); return v; };
  const sig = String.fromCharCode(...b.subarray(0, 6));
  if (sig !== 'GIF87a' && sig !== 'GIF89a') throw new GifError('signature');
  p = 6;
  const w = u16(), h = u16();
  if (!w || !h || w * h > maxPixels) throw new GifError('size');
  const flags = u8(); const bgIndex = u8(); u8();
  let gct = null;
  if (flags & 0x80) {
    const size = 2 << (flags & 7);
    gct = b.subarray(p, p + size * 3); p += size * 3;
  }
  const frames = [];
  let canvas = new Uint8ClampedArray(w * h * 4); // transparent at start
  let gce = { disposal: 0, delay: 0, transparent: -1 };
  let loops = 0;
  let total = 0;
  while (p < b.length) {
    const block = u8();
    if (block === 0x3b) break; // trailer
    if (block === 0x21) { // extension
      const label = u8();
      if (label === 0xf9) {
        const size = u8(); const start = p;
        const pf = b[p]; const delay = b[p + 1] | (b[p + 2] << 8); const ti = b[p + 3];
        gce = { disposal: (pf >> 2) & 7, delay: delay * 10, transparent: pf & 1 ? ti : -1 };
        p = start + size;
        while (u8() !== 0) p += b[p - 1];
      } else if (label === 0xff) {
        const size = u8(); const id = String.fromCharCode(...b.subarray(p, p + size)); p += size;
        let sub;
        while ((sub = u8()) !== 0) {
          if (/NETSCAPE2\.0|ANIMEXTS1\.0/.test(id) && sub >= 3 && b[p] === 1) loops = b[p + 1] | (b[p + 2] << 8);
          p += sub;
        }
      } else {
        let sub;
        while ((sub = u8()) !== 0) p += sub;
      }
      continue;
    }
    if (block !== 0x2c) throw new GifError('block');
    const fx = u16(), fy = u16(), fw = u16(), fh = u16(); const ff = u8();
    let ct = gct;
    if (ff & 0x80) { const size = 2 << (ff & 7); ct = b.subarray(p, p + size * 3); p += size * 3; }
    const interlaced = !!(ff & 0x40);
    const minCode = u8();
    if (minCode < 2 || minCode > 11) throw new GifError('lzw');
    // collect the data sub-blocks
    let len = 0; const parts = [];
    let sub;
    while ((sub = u8()) !== 0) { parts.push(b.subarray(p, p + sub)); len += sub; p += sub; if (p > b.length) throw new GifError('truncated'); }
    const data = new Uint8Array(len);
    let o = 0; for (const part of parts) { data.set(part, o); o += part.length; }
    if (frames.length >= maxFrames) throw new GifError('frames');
    total += w * h * 4;
    if (total > maxTotal) throw new GifError('memory');
    const idx = new Uint8Array(fw * fh);
    readLzw(minCode, data, fw * fh, idx);
    // the picture before this frame, for disposal 3
    const before = gce.disposal === 3 ? canvas.slice() : null;
    const rowOf = interlaced ? interlaceRows(fh) : null;
    if (ct) {
      const nColors = ct.length / 3;
      for (let yy = 0; yy < fh; yy++) {
        const ty = fy + (rowOf ? rowOf[yy] : yy);
        if (ty >= h) continue;
        for (let xx = 0; xx < fw; xx++) {
          const tx = fx + xx;
          if (tx >= w) continue;
          const ci = idx[yy * fw + xx];
          if (ci === gce.transparent || ci >= nColors) continue;
          const d = (ty * w + tx) * 4;
          canvas[d] = ct[ci * 3]; canvas[d + 1] = ct[ci * 3 + 1]; canvas[d + 2] = ct[ci * 3 + 2]; canvas[d + 3] = 255;
        }
      }
    }
    frames.push({ rgba: canvas.slice(), delay: gce.delay < 20 ? 100 : gce.delay });
    // dispose for the next frame
    if (gce.disposal === 2) {
      for (let yy = fy; yy < Math.min(h, fy + fh); yy++) canvas.fill(0, (yy * w + fx) * 4, (yy * w + Math.min(w, fx + fw)) * 4);
    } else if (gce.disposal === 3 && before) canvas = before;
    gce = { disposal: 0, delay: 0, transparent: -1 };
  }
  if (!frames.length) throw new GifError('empty');
  return { w, h, frames, loops, bg: bgIndex };
}

function interlaceRows(h) {
  const rows = new Int32Array(h);
  let i = 0;
  for (const [start, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let y = start; y < h; y += step) rows[i++] = y;
  return rows;
}

// Scales RGBA pixels down by averaging (box filter); keeps alpha.
export function downscale(rgba, w, h, nw, nh) {
  if (nw === w && nh === h) return rgba;
  const out = new Uint8ClampedArray(nw * nh * 4);
  const sx = w / nw, sy = h / nh;
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, bl = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * w + xx) * 4;
        const al = rgba[i + 3];
        r += rgba[i] * al; g += rgba[i + 1] * al; bl += rgba[i + 2] * al; a += al; n++;
      }
      const o = (y * nw + x) * 4;
      if (a) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = bl / a; }
      out[o + 3] = a / n;
    }
  }
  return out;
}

// What kind of picture the bytes are (the real type from the first bytes, not the file name)
export function sniffImage(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const s = (i, n) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length > 6 && (s(0, 6) === 'GIF89a' || s(0, 6) === 'GIF87a')) return 'image/gif';
  if (b.length > 8 && b[0] === 0x89 && s(1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'image/webp';
  return null;
}
