// GIF encoder for the export of animated memes: one palette per frame (median cut over a 15-bit
// histogram, at most 256 colours), only the part of a frame that changed is stored, LZW
// compression, endless loop. Pure JavaScript, runs in the worker (gif/worker.js) and in Node.

// a growing byte buffer (a plain array of numbers would need eight times the memory)
class Bytes {
  constructor(n = 1 << 16) { this.a = new Uint8Array(n); this.n = 0; }
  need(k) { if (this.n + k > this.a.length) { const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  byte(v) { this.need(1); this.a[this.n++] = v; }
  bytes(arr, from = 0, to = arr.length) { this.need(to - from); for (let i = from; i < to; i++) this.a[this.n++] = arr[i]; }
  u16(v) { this.byte(v & 255); this.byte((v >> 8) & 255); }
  str(s) { for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); }
  done() { return this.a.slice(0, this.n); }
}

// ---------- colour reduction ----------
const ch = (k, c) => (c === 0 ? k >> 10 : c === 1 ? (k >> 5) & 31 : k & 31);
function boxOf(bins, count) {
  let pix = 0;
  const lo = [31, 31, 31], hi = [0, 0, 0];
  for (const k of bins) {
    pix += count[k];
    for (let c = 0; c < 3; c++) { const v = ch(k, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
  }
  const r = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  // green matters most to the eye, then red, then blue
  const w = [r[0] * 1.0, r[1] * 1.2, r[2] * 0.8];
  const c = w[1] >= w[0] && w[1] >= w[2] ? 1 : w[0] >= w[2] ? 0 : 2;
  return { bins, pix, c, range: r[c], score: bins.length > 1 && r[c] > 0 ? pix * (w[c] + 1) : -1 };
}

export function quantize(rgba, maxColors = 256, step = 1) {
  const count = new Uint32Array(32768);
  const sr = new Float64Array(32768), sg = new Float64Array(32768), sb = new Float64Array(32768);
  for (let i = 0; i < rgba.length; i += 4 * step) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    count[k]++; sr[k] += r; sg[k] += g; sb[k] += b;
  }
  const bins = [];
  for (let k = 0; k < 32768; k++) if (count[k]) bins.push(k);
  let boxes;
  if (bins.length <= maxColors) boxes = bins.map((k) => ({ bins: [k] }));
  else {
    boxes = [boxOf(bins, count)];
    while (boxes.length < maxColors) {
      let best = -1, bs = -1;
      for (let i = 0; i < boxes.length; i++) if (boxes[i].score > bs) { bs = boxes[i].score; best = i; }
      if (best < 0) break;
      const bx = boxes[best];
      const sorted = bx.bins.slice().sort((a, b) => ch(a, bx.c) - ch(b, bx.c));
      let acc = 0, cut = 1;
      const half = bx.pix / 2;
      for (let i = 0; i < sorted.length - 1; i++) { acc += count[sorted[i]]; cut = i + 1; if (acc >= half) break; }
      boxes.splice(best, 1, boxOf(sorted.slice(0, cut), count), boxOf(sorted.slice(cut), count));
    }
  }
  const palette = new Uint8Array(256 * 3);
  const lut = new Int16Array(32768).fill(-1);
  boxes.forEach((bx, i) => {
    let n = 0, r = 0, g = 0, b = 0;
    for (const k of bx.bins) { n += count[k]; r += sr[k]; g += sg[k]; b += sb[k]; }
    palette[i * 3] = Math.round(r / n); palette[i * 3 + 1] = Math.round(g / n); palette[i * 3 + 2] = Math.round(b / n);
    for (const k of bx.bins) lut[k] = i;
  });
  return { palette, size: Math.max(1, boxes.length), lut };
}

// palette index for every pixel; bins that were not sampled get the nearest colour
function mapPixels(rgba, q) {
  const n = rgba.length / 4;
  const out = new Uint8Array(n);
  const { palette, size, lut } = q;
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let v = lut[k];
    if (v < 0) {
      let bd = Infinity;
      for (let c = 0; c < size; c++) {
        const dr = palette[c * 3] - r, dg = palette[c * 3 + 1] - g, db = palette[c * 3 + 2] - b;
        const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
        if (d < bd) { bd = d; v = c; }
      }
      lut[k] = v;
    }
    out[p] = v;
  }
  return out;
}

// ---------- LZW ----------
function lzw(indices, minCodeSize, out) {
  const clear = 1 << minCodeSize, eoi = clear + 1;
  let codeSize = minCodeSize + 1, next = eoi + 1;
  // dictionary: (prefix code, next index) -> code, as an open hash table
  const HSIZE = 5003;
  const hkey = new Int32Array(HSIZE).fill(-1), hval = new Int32Array(HSIZE);
  let cur = 0, bits = 0;
  const block = new Uint8Array(255);
  let bl = 0;
  const flushByte = (byte) => { block[bl++] = byte; if (bl === 255) { out.byte(255); out.bytes(block, 0, 255); bl = 0; } };
  const emit = (code) => {
    cur |= code << bits; bits += codeSize;
    while (bits >= 8) { flushByte(cur & 255); cur >>= 8; bits -= 8; }
  };
  const reset = () => { hkey.fill(-1); next = eoi + 1; codeSize = minCodeSize + 1; };
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    let h = ((k << 4) ^ prefix) % HSIZE;
    let found = -1;
    while (hkey[h] !== -1) { if (hkey[h] === key) { found = hval[h]; break; } h = h + 1 === HSIZE ? 0 : h + 1; }
    if (found >= 0) { prefix = found; continue; }
    emit(prefix);
    if (next < 4096) {
      hkey[h] = key; hval[h] = next++;
      if (next > (1 << codeSize) && codeSize < 12) codeSize++;
    } else {
      emit(clear);
      reset();
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) flushByte(cur & 255);
  if (bl) { out.byte(bl); out.bytes(block, 0, bl); }
  out.byte(0);
}

function crop(px, w, x0, y0, cw, chh) {
  const out = new Uint8ClampedArray(cw * chh * 4);
  for (let y = 0; y < chh; y++) out.set(px.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
  return out;
}

// ---------- the file ----------
// frames: [{ rgba (Uint8ClampedArray w*h*4), delay (ms) }]; onProgress(done, total)
export function encodeGif(w, h, frames, { maxColors = 256, loop = 0, onProgress } = {}) {
  const out = new Bytes(Math.max(1 << 16, w * h));
  out.str('GIF89a');
  out.u16(w); out.u16(h);
  out.byte(0x70); out.byte(0); out.byte(0); // no global colour table
  out.byte(0x21); out.byte(0xff); out.byte(11); out.str('NETSCAPE2.0'); out.byte(3); out.byte(1); out.u16(loop); out.byte(0);
  let prev = null;
  frames.forEach((f, fi) => {
    const px = f.rgba;
    // the rectangle that changed since the last frame (the rest stays: disposal 1)
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
    if (prev) {
      x0 = w; y0 = h; x1 = -1; y1 = -1;
      for (let y = 0; y < h; y++) {
        const row = y * w * 4;
        for (let x = 0; x < w; x++) {
          const i = row + x * 4;
          if (px[i] !== prev[i] || px[i + 1] !== prev[i + 1] || px[i + 2] !== prev[i + 2]) {
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
    }
    const fw = x1 - x0 + 1, fh = y1 - y0 + 1;
    const part = fw === w && fh === h ? px : crop(px, w, x0, y0, fw, fh);
    const q = quantize(part, maxColors, part.length > 1200000 ? 2 : 1);
    const idx = mapPixels(part, q);
    let tableBits = 1;
    while ((1 << tableBits) < q.size) tableBits++;
    const delay = Math.max(2, Math.round((f.delay || 100) / 10));
    out.byte(0x21); out.byte(0xf9); out.byte(4); out.byte(0x04); out.u16(delay); out.byte(0); out.byte(0);
    out.byte(0x2c); out.u16(x0); out.u16(y0); out.u16(fw); out.u16(fh);
    out.byte(0x80 | (tableBits - 1));
    for (let i = 0; i < (1 << tableBits); i++) { out.byte(q.palette[i * 3] || 0); out.byte(q.palette[i * 3 + 1] || 0); out.byte(q.palette[i * 3 + 2] || 0); }
    const minCode = Math.max(2, tableBits);
    out.byte(minCode);
    lzw(idx, minCode, out);
    prev = px;
    onProgress?.(fi + 1, frames.length);
  });
  out.byte(0x3b);
  return out.done();
}
