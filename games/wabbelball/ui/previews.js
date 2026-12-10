// Little pictures for the menus: a figure, a ball, a beach. Drawn with the same code as the game.
import { drawBlobPreview } from '../render/blob.js';
import { drawBallPreview } from '../render/ball.js';
import { Scene } from '../render/scene.js';
import { h } from './dom.js';

const dpr = () => Math.min(2, globalThis.devicePixelRatio || 1);

export function blobCanvas(color, skin, mood = 'neutral', w = 84, hh = 84) {
  const c = h('canvas', { width: Math.round(w * dpr()), height: Math.round(hh * dpr()), 'aria-hidden': 'true' });
  c.style.width = `${w}px`; c.style.height = `${hh}px`;
  drawBlobPreview(c, skin, color, mood, 0.5);
  return c;
}

export function ballCanvas(design, size = 84) {
  const c = h('canvas', { width: Math.round(size * dpr()), height: Math.round(size * dpr()), 'aria-hidden': 'true' });
  c.style.width = `${size}px`; c.style.height = `${size}px`;
  drawBallPreview(c, design, 0.6);
  return c;
}

const mapCache = new Map();
// beach preview (16:9), drawn once per beach and size
export function mapCanvas(id, w = 192) {
  const hh = Math.round(w * 9 / 16), k = `${id}|${w}`;
  const c = h('canvas', { width: Math.round(w * dpr()), height: Math.round(hh * dpr()), 'aria-hidden': 'true' });
  let src = mapCache.get(k);
  if (!src) {
    const W = c.width, H = c.height;
    src = document.createElement('canvas'); src.width = W; src.height = H;
    const g = src.getContext('2d');
    const s = new Scene(id), x0 = -133, x1 = 933, y0 = 0, y1 = 600, res = W / (x1 - x0);
    s.build({ x0, y0, x1, y1, res }, 'medium');
    g.setTransform(res, 0, 0, res * (H / ((y1 - y0) * res)), -x0 * res, 0);
    s.drawBack(g, 0, 0, { anim: false });
    s.drawGround(g, 0, { anim: false });
    s.drawNet(g, 0, 0);
    mapCache.set(k, src);
  }
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
