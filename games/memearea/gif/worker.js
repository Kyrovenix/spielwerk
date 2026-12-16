// Worker for the heavy picture work, so the page stays responsive: encoding the exported GIF and
// decoding uploaded or animated templates. Messages:
//   { id, type: 'encode', w, h, frames: [ArrayBuffer], delays: [ms], maxColors }
//      -> progress { id, progress } … then { id, ok: true, gif: ArrayBuffer }
//   { id, type: 'decode', bytes: ArrayBuffer, maxSide, maxFrames }
//      -> { id, ok: true, w, h, frames: [ArrayBuffer], delays }
import { encodeGif } from './encode.js';
import { decodeGif, downscale } from './decode.js';

self.onmessage = (e) => {
  const m = e.data || {};
  try {
    if (m.type === 'encode') {
      const frames = m.frames.map((buf, i) => ({ rgba: new Uint8ClampedArray(buf), delay: m.delays[i] }));
      let last = 0;
      const gif = encodeGif(m.w, m.h, frames, {
        maxColors: m.maxColors || 256,
        onProgress: (d, n) => { const now = Date.now(); if (now - last > 120 || d === n) { last = now; self.postMessage({ id: m.id, progress: d / n }); } },
      });
      self.postMessage({ id: m.id, ok: true, gif: gif.buffer }, [gif.buffer]);
    } else if (m.type === 'decode') {
      const g = decodeGif(new Uint8Array(m.bytes), { maxFrames: m.maxFrames || 150 });
      const side = Math.max(g.w, g.h);
      const k = m.maxSide && side > m.maxSide ? m.maxSide / side : 1;
      const w = Math.max(1, Math.round(g.w * k)), h = Math.max(1, Math.round(g.h * k));
      const frames = g.frames.map((f) => (k < 1 ? downscale(f.rgba, g.w, g.h, w, h) : f.rgba).buffer);
      self.postMessage({ id: m.id, ok: true, w, h, frames, delays: g.frames.map((f) => f.delay) }, frames);
    } else throw new Error('unknown');
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, error: String(err?.message || err) });
  }
};
