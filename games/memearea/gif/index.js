// The page's side of gif/worker.js: one worker for the whole game, started when first needed.
// Without workers (old browsers, blocked) the same code runs on the page in small steps.
import { encodeGif as encodeHere } from './encode.js';
import { decodeGif as decodeHere, downscale } from './decode.js';

let worker = null, broken = false, seq = 0;
const jobs = new Map();

function getWorker() {
  if (broken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data || {};
      const job = jobs.get(m.id);
      if (!job) return;
      if ('progress' in m) { job.onProgress?.(m.progress); return; }
      jobs.delete(m.id);
      if (m.ok) job.resolve(m); else job.reject(new Error(m.error || 'worker'));
    };
    worker.onerror = (e) => {
      // the worker could not start (old browser, security setting): continue without it
      console.warn('Meme Area: Worker nicht verfügbar, rechne auf der Seite', e?.message || e);
      broken = true;
      for (const [id, job] of jobs) { jobs.delete(id); job.fallback(); }
      try { worker.terminate(); } catch { /* gone */ }
      worker = null;
    };
  } catch { broken = true; worker = null; }
  return worker;
}

function run(msg, transfer, fallback, onProgress) {
  return new Promise((resolve, reject) => {
    const w = getWorker();
    const id = ++seq;
    const job = { resolve, reject, onProgress, fallback: () => fallback().then(resolve, reject) };
    if (!w) { job.fallback(); return; }
    jobs.set(id, job);
    w.postMessage({ ...msg, id }, transfer);
  });
}

const pause = () => new Promise((r) => setTimeout(r, 0));

// frames: [{ rgba: Uint8ClampedArray, delay }] -> Uint8Array (the GIF file)
export async function encodeGif(w, h, frames, { maxColors = 256, onProgress } = {}) {
  const copies = frames.map((f) => f.rgba.slice().buffer);
  const r = await run({ type: 'encode', w, h, frames: copies, delays: frames.map((f) => f.delay), maxColors }, copies, async () => {
    await pause();
    const gif = encodeHere(w, h, frames, { maxColors, onProgress: (d, n) => onProgress?.(d / n) });
    return { gif: gif.buffer };
  }, onProgress);
  return new Uint8Array(r.gif);
}

// bytes: ArrayBuffer of a GIF -> { w, h, frames: [{ rgba, delay }] }, scaled to maxSide
export async function decodeGif(bytes, { maxSide = 480, maxFrames = 150 } = {}) {
  const copy = bytes.slice(0);
  const r = await run({ type: 'decode', bytes: copy, maxSide, maxFrames }, [copy], async () => {
    await pause();
    const g = decodeHere(new Uint8Array(bytes), { maxFrames });
    const side = Math.max(g.w, g.h), k = side > maxSide ? maxSide / side : 1;
    const w = Math.max(1, Math.round(g.w * k)), h = Math.max(1, Math.round(g.h * k));
    return { w, h, frames: g.frames.map((f) => (k < 1 ? downscale(f.rgba, g.w, g.h, w, h) : f.rgba).buffer), delays: g.frames.map((f) => f.delay) };
  });
  return { w: r.w, h: r.h, frames: r.frames.map((buf, i) => ({ rgba: new Uint8ClampedArray(buf), delay: r.delays[i] })) };
}

export function stopWorker() {
  try { worker?.terminate(); } catch { /* gone */ }
  worker = null;
  for (const [id, job] of jobs) { jobs.delete(id); job.reject(new Error('stopped')); }
}
