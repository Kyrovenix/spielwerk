// Draws a meme: the template frame and the text layers. The same code draws the editor, the
// voting, the results and the exported PNG/GIF, so a meme looks the same everywhere.
import { fontOf } from '../core/layers.js';
import { maskText } from '../core/filter.js';

export const LINE_HEIGHT = 1.12;

// Positions stay relative to the *picture*. The protocol already permits y from
// -0.2 to 1.2. A caption just outside it gets its own space, on every screen and
// in the export. Drag both layers onto the picture and its original bounds return.
export const captionOffset = ({ w, h }) => Math.min(0.18, 0.1 * w / h);

export function captionFrame(tpl, layers) {
  const band = Math.ceil(2 * captionOffset(tpl) * tpl.h);
  const top = layers.some((l) => l.y < 0) ? band : 0;
  const bottom = layers.some((l) => l.y > 1) ? band : 0;
  return { top, h: tpl.h + top + bottom };
}

export function beginFrame(ctx, tpl, frame) {
  const sx = ctx.canvas.width / tpl.w, sy = ctx.canvas.height / frame.h;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  if (frame.h !== tpl.h) {
    ctx.fillStyle = '#100d19';
    ctx.fillRect(0, 0, tpl.w, frame.h);
  }
  ctx.translate(0, frame.top);
}

export function fontString(l, px) {
  return `${l.i ? 'italic ' : ''}${l.b ? 700 : 400} ${Math.max(1, px).toFixed(2)}px "${fontOf(l.f).css}", Impact, "Arial Black", sans-serif`;
}

const shown = (l, opts) => {
  let t = String(l.tx || '');
  if (opts?.filter) t = maskText(t, opts.family !== false);
  return l.u ? t.toLocaleUpperCase('de-CH') : t;
};

// breaks a text into lines that fit `maxW` (explicit line breaks stay; a too long word is split)
export function wrapText(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(/(\s+)/).filter((x) => x.length);
    let line = '';
    for (const w of words) {
      const test = line + w;
      if (!line || ctx.measureText(test.trimEnd()).width <= maxW) { line = test; continue; }
      out.push(line.trimEnd());
      line = /^\s+$/.test(w) ? '' : w;
      // a single word longer than the box: split it
      while (ctx.measureText(line).width > maxW && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxW) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    // a too long first word
    while (line && ctx.measureText(line).width > maxW && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxW) cut--;
      out.push(line.slice(0, cut));
      line = line.slice(cut);
    }
    out.push(line.trimEnd());
  }
  return out;
}

// Layout of one layer for a template of W x H: { lines, px, lh, s, w (text width), h (text height) }.
// wrap: true in the editor (live text), false for memes from the network (their lines are final).
export function layoutLayer(ctx, l, W, H, { wrap = true, opts } = {}) {
  const text = shown(l, opts);
  const maxW = l.w * W;
  let px = l.s * W;
  ctx.font = fontString(l, px);
  let lines = wrap ? wrapText(ctx, text, maxW) : text.split('\n');
  // Fit the default captions to their own band, including a little room for the stroke.
  if (wrap && l.fit && text.trim()) {
    const band = l.y < 0 || l.y > 1;
    const maxH = band ? 1.75 * captionOffset({ w: W, h: H }) * H : H * 0.3;
    let guard = 0;
    while (guard++ < 40 && px > W * 0.021 && (lines.length * px * LINE_HEIGHT > maxH || lines.length > 3)) {
      px *= 0.93;
      ctx.font = fontString(l, px);
      lines = wrapText(ctx, text, maxW);
    }
  }
  let tw = 0;
  for (const line of lines) tw = Math.max(tw, ctx.measureText(line).width);
  const lh = px * LINE_HEIGHT;
  return { lines, px, lh, s: px / W, w: Math.min(tw, maxW), h: lines.length * lh };
}

export function drawLayer(ctx, l, W, H, lay) {
  if (!lay.lines.some((x) => x.trim())) return;
  const { px, lh } = lay;
  const maxW = l.w * W;
  ctx.save();
  ctx.translate(l.x * W, l.y * H);
  if (l.r) ctx.rotate((l.r * Math.PI) / 180);
  ctx.globalAlpha = l.o ?? 1;
  ctx.font = fontString(l, px);
  ctx.textBaseline = 'middle';
  ctx.textAlign = l.a === 'l' ? 'left' : l.a === 'r' ? 'right' : 'center';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  const ax = l.a === 'l' ? -maxW / 2 : l.a === 'r' ? maxW / 2 : 0;
  const y0 = -((lay.lines.length - 1) * lh) / 2;
  const sw = (l.sw || 0) * px;
  const shadow = (on) => {
    if (on && l.sh > 0) {
      ctx.shadowColor = `rgba(0,0,0,${(0.35 + 0.5 * l.sh).toFixed(3)})`;
      ctx.shadowBlur = px * 0.22 * l.sh;
      ctx.shadowOffsetX = px * 0.05 * l.sh;
      ctx.shadowOffsetY = px * 0.07 * l.sh;
    } else { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
  };
  lay.lines.forEach((line, i) => {
    const y = y0 + i * lh;
    if (sw > 0) {
      shadow(true);
      ctx.lineWidth = sw;
      ctx.strokeStyle = l.sc;
      ctx.strokeText(line, ax, y, maxW);
      shadow(false);
    } else shadow(true);
    ctx.fillStyle = l.c;
    ctx.fillText(line, ax, y, maxW);
    shadow(false);
  });
  ctx.restore();
}

// tpl: render/template.js; frame: frame index; layers: cleaned layers
// opts: { wrap, filter, family, layouts (reuse), bg }
export function drawMeme(ctx, tpl, frame, layers, W, H, opts = {}) {
  ctx.save();
  ctx.fillStyle = opts.bg || '#000';
  ctx.fillRect(0, 0, W, H);
  if (tpl) tpl.draw(ctx, frame, 0, 0, W, H);
  ctx.restore();
  const lays = [];
  layers.forEach((l, i) => {
    const lay = opts.layouts?.[i] || layoutLayer(ctx, l, W, H, { wrap: opts.wrap !== false, opts });
    lays.push(lay);
    drawLayer(ctx, l, W, H, lay);
  });
  return lays;
}

// the rotated box of a layer in template pixels: centre, half size, angle (for hit tests and handles)
export function layerBox(l, lay, W, H, pad = 0) {
  const boxW = Math.max(lay.w, Math.min(l.w * W, lay.px * 1.2)) / 2 + pad;
  return { cx: l.x * W, cy: l.y * H, hw: Math.max(l.w * W / 2, boxW) , hh: Math.max(lay.h, lay.px) / 2 + pad, a: ((l.r || 0) * Math.PI) / 180 };
}

// is the point (template pixels) inside the box?
export function inBox(b, x, y) {
  const dx = x - b.cx, dy = y - b.cy;
  const c = Math.cos(-b.a), s = Math.sin(-b.a);
  const rx = dx * c - dy * s, ry = dx * s + dy * c;
  return Math.abs(rx) <= b.hw && Math.abs(ry) <= b.hh;
}

// the credit line burnt into an exported picture (CC BY / CC BY-SA need it)
export function drawCredit(ctx, W, H, text) {
  if (!text) return;
  const px = Math.max(9, Math.round(W * 0.022));
  ctx.save();
  ctx.font = `600 ${px}px "Roboto", Arial, sans-serif`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'right';
  const pad = Math.round(px * 0.35);
  const tw = Math.min(W - pad * 2, ctx.measureText(text).width);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(W - tw - pad * 2, H - px - pad * 2, tw + pad * 2, px + pad * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(text, W - pad, H - pad, W - pad * 2);
  ctx.restore();
}
