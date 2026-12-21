// The meme editor. The picture is drawn on a canvas with the same renderer as the voting and the
// export (render/meme.js); the text boxes are moved, turned and scaled on it with the mouse, a pen or
// fingers (two fingers: pinch and turn). Text is typed in a normal text field, so the phone's
// keyboard, autocorrect and emoji work as usual.
import { h, button, icon, clear } from './dom.js';
import { t, getLang } from '../i18n.js';
import { FONTS, SWATCHES, MAX_LAYERS, newLayer, classicLayers, cleanLayer, cleanLayers, fontOf } from '../core/layers.js';
import { drawMeme, layoutLayer, layerBox, inBox, captionOffset, captionFrame, beginFrame } from '../render/meme.js';
import { loadTemplate, preload } from '../render/template.js';
import { ensureFonts } from '../render/fonts.js';
import { entryOf, entryName, creditLine } from '../data/catalog.js';

const HANDLE = 14; // handle size in screen pixels
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Editor {
  // opts: { queue: [template ids], index, maxIndex (rerolls), layers, onChange(layers, index), onReroll(index) }
  constructor(app, opts) {
    this.app = app;
    this.opts = opts;
    this.queue = opts.queue || [];
    this.index = Math.min(opts.index || 0, Math.max(0, this.queue.length - 1));
    this.layers = cleanLayers(opts.layers || []);
    this.sel = this.layers.length ? 0 : -1;
    this.undoStack = []; this.redoStack = [];
    this.tpl = null; this.lays = [];
    this.ptrs = new Map();
    this.gesture = null;
    this.tab = 'text';
    this.ac = new AbortController();
    this.raf = 0; this.dirty = true; this.t0 = performance.now();
    this.build();
    this.setTemplate(this.index, false);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- layout ----------
  build() {
    const on = (el, ev, fn, o) => el.addEventListener(ev, fn, { signal: this.ac.signal, ...o });
    this.canvas = h('canvas', { 'aria-label': t('round.yourTpl'), role: 'img' });
    this.box = h('div', { class: 'ma-canvas-box' }, this.canvas);
    this.tplName = h('div', { class: 'ma-tplname' });
    this.stage = h('div', { class: 'ma-ed-stage' }, this.box, this.tplName);
    this.tools = h('div', { class: 'ma-tools' });
    this.el = h('div', { class: 'ma-ed' }, this.stage, this.tools);
    on(this.canvas, 'pointerdown', (e) => this.down(e));
    on(this.canvas, 'pointermove', (e) => this.move(e));
    on(this.canvas, 'pointerup', (e) => this.up(e));
    on(this.canvas, 'pointercancel', (e) => this.up(e));
    on(this.canvas, 'dblclick', () => this.focusText());
    on(this.canvas, 'wheel', (e) => this.wheel(e), { passive: false });
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.stage);
    // phones: keep the picture visible above the keyboard
    if (globalThis.visualViewport) on(visualViewport, 'resize', () => this.fit());
    this.drawTools();
  }

  fit() {
    if (!this.tpl) return;
    const sw = this.stage.clientWidth || 320;
    const root = this.app.root.getBoundingClientRect();
    const kbd = this.app.root.classList.contains('ma-kbd');
    const vv = globalThis.visualViewport;
    // where the canvas starts in the frame (header and the row above it, without the scrolling)
    const main = this.box.closest('.ma-main');
    const mr = main ? main.getBoundingClientRect() : root;
    const top = Math.max(52, this.box.getBoundingClientRect().top - mr.top + (main ? main.scrollTop : 0) + (mr.top - root.top));
    // below the canvas: the caption and the submit button (wide: the tools are beside the canvas)
    const wide = this.app.root.clientWidth > 820;
    let maxH = root.height - top - (wide ? 120 : 150);
    // with the keyboard open, the text field and the canvas share what is left of the screen
    if (kbd) maxH = vv ? Math.min(root.height - 52, vv.height * 0.42) : root.height * 0.42;
    maxH = Math.max(160, maxH);
    this.frame = captionFrame(this.tpl, this.layers);
    const ar = this.tpl.w / this.frame.h;
    let w = Math.min(sw, maxH * ar);
    w = Math.max(1, Math.floor(w));
    const hgt = Math.floor(w / ar);
    this.box.style.width = `${w}px`; this.box.style.height = `${hgt}px`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(hgt * dpr);
    this.cssScale = w / this.tpl.w; // screen pixels per template pixel
    this.dirty = true;
  }

  async setTemplate(i, animate = true) {
    const id = this.queue[i];
    if (!id) return;
    this.index = i;
    this.loading = true;
    this.opts.onLoading?.(true);
    try {
      const tpl = await loadTemplate(id);
      if (this.destroyed || i !== this.index) return;
      // Rerolls keep the text. Centre the edge captions in the new aspect ratio.
      for (const l of this.layers) {
        if (!l.fit) continue;
        if (l.y < 0) l.y = -captionOffset(tpl);
        if (l.y > 1) l.y = 1 + captionOffset(tpl);
      }
      this.tpl = tpl;
      this.t0 = performance.now();
      const e = entryOf(id) || tpl.entry;
      clear(this.tplName).append(`${t('editor.credit')}: ${entryName(e, getLang())}`, creditLine(e, getLang()) ? ` · ${creditLine(e, getLang())}` : '');
      if (animate && !this.app.calm) { this.box.classList.remove('ma-reroll-anim'); void this.box.offsetWidth; this.box.classList.add('ma-reroll-anim'); }
      this.fit();
      // the next template of the queue, in case of a reroll
      preload(this.queue.slice(i + 1, i + 2));
      if (animate) this.changed(true);
    } catch (err) {
      if (this.destroyed || i !== this.index) return;
      console.warn('Meme Area: Vorlage nicht geladen', id, err);
      this.opts.onLoadError?.(i);
    } finally {
      if (this.index === i && !this.destroyed) {
        this.loading = false;
        this.opts.onLoading?.(false);
      }
    }
    if (this.destroyed || this.index !== i) return;
    await ensureFonts(this.layers);
    if (this.destroyed || this.index !== i) return;
    this.dirty = true;
    this.drawTools();
  }

  // ---------- drawing ----------
  loop(now) {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const frame = this.app.calm ? this.tpl?.still : this.tpl?.frameAt(now - this.t0);
    if (!this.dirty && frame === this.lastFrame) return;
    this.lastFrame = frame;
    this.dirty = false;
    this.render(now);
  }

  render(now = performance.now()) {
    const c = this.canvas, ctx = c.getContext('2d');
    if (!this.tpl || !c.width) return;
    const W = this.tpl.w, H = this.tpl.h;
    beginFrame(ctx, this.tpl, this.frame);
    const frame = this.app.calm ? this.tpl.still : this.tpl.frameAt(now - this.t0);
    this.lays = drawMeme(ctx, this.tpl, frame, this.layers, W, H, { wrap: true });
    // selection and handles (not part of the meme)
    if (this.sel >= 0 && this.layers[this.sel] && !this.previewing) {
      const l = this.layers[this.sel], lay = this.lays[this.sel];
      const px = 1 / this.cssScale;
      const b = layerBox(l, lay, W, H, 6 * px);
      ctx.save();
      ctx.translate(b.cx, b.cy); ctx.rotate(b.a);
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.strokeStyle = '#c6ff3a';
      ctx.strokeRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
      ctx.setLineDash([]);
      const knob = (x, y, color, r = HANDLE / 2) => { ctx.beginPath(); ctx.arc(x, y, r * px, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2 * px; ctx.strokeStyle = '#150c26'; ctx.stroke(); };
      knob(b.hw, b.hh, '#c6ff3a', HANDLE / 1.6); // rotate + scale
      knob(-b.hw, 0, '#ffffff'); knob(b.hw, 0, '#ffffff'); // width
      // rotate/scale symbol
      ctx.strokeStyle = '#150c26'; ctx.lineWidth = 1.6 * px;
      ctx.beginPath(); ctx.arc(b.hw, b.hh, 4 * px, 0.3, Math.PI * 1.6); ctx.stroke();
      ctx.restore();
      if (this.snapX) { ctx.save(); ctx.strokeStyle = 'rgba(58,224,255,.9)'; ctx.lineWidth = 1.5 * px; ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); ctx.restore(); }
      if (this.snapY) { ctx.save(); ctx.strokeStyle = 'rgba(58,224,255,.9)'; ctx.lineWidth = 1.5 * px; ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke(); ctx.restore(); }
    }
  }

  // ---------- pointer input ----------
  toTpl(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * this.tpl.w / r.width, y: (e.clientY - r.top) * this.frame.h / r.height - this.frame.top };
  }

  hit(p) {
    if (!this.tpl) return { kind: 'none' };
    const W = this.tpl.w, H = this.tpl.h, px = 1 / this.cssScale;
    if (this.sel >= 0 && this.layers[this.sel] && this.lays[this.sel]) {
      const l = this.layers[this.sel];
      const b = layerBox(l, this.lays[this.sel], W, H, 6 * px);
      const local = (x, y) => { const c = Math.cos(b.a), s = Math.sin(b.a); return { x: b.cx + x * c - y * s, y: b.cy + x * s + y * c }; };
      const near = (q, r = HANDLE * 1.3 * px) => Math.hypot(p.x - q.x, p.y - q.y) <= r;
      if (near(local(b.hw, b.hh))) return { kind: 'rs', i: this.sel, b };
      if (near(local(b.hw, 0))) return { kind: 'w', i: this.sel, b, side: 1 };
      if (near(local(-b.hw, 0))) return { kind: 'w', i: this.sel, b, side: -1 };
    }
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const lay = this.lays[i];
      if (!lay) continue;
      if (inBox(layerBox(this.layers[i], lay, W, H, 8 * px), p.x, p.y)) return { kind: 'move', i };
    }
    return { kind: 'none' };
  }

  down(e) {
    if (!this.tpl) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    const p = this.toTpl(e);
    this.ptrs.set(e.pointerId, p);
    if (this.ptrs.size === 2 && this.sel >= 0) {
      // two fingers: pinch to scale, turn to rotate
      const [a, b] = [...this.ptrs.values()];
      const l = this.layers[this.sel];
      this.gesture = { kind: 'pinch', d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x), s0: l.s, w0: l.w, r0: l.r };
      return;
    }
    if (this.ptrs.size > 1) return;
    const hit = this.hit(p);
    if (hit.kind === 'none') {
      if (this.sel !== -1) { this.sel = -1; this.dirty = true; this.drawTools(); }
      this.gesture = null;
      return;
    }
    if (hit.i !== this.sel) { this.sel = hit.i; this.drawTools(); }
    const l = this.layers[hit.i];
    this.snapshot();
    const W = this.tpl.w, H = this.tpl.h;
    if (hit.kind === 'move') this.gesture = { kind: 'move', p0: p, x0: l.x, y0: l.y, moved: false, t: performance.now() };
    else if (hit.kind === 'rs') {
      const cx = l.x * W, cy = l.y * H;
      this.gesture = { kind: 'rs', cx, cy, d0: Math.max(4, Math.hypot(p.x - cx, p.y - cy)), a0: Math.atan2(p.y - cy, p.x - cx), s0: l.s, w0: l.w, r0: l.r };
    } else if (hit.kind === 'w') this.gesture = { kind: 'w', cx: l.x * W, cy: l.y * H, a: (l.r * Math.PI) / 180 };
    this.dirty = true;
  }

  move(e) {
    if (!this.ptrs.has(e.pointerId)) return;
    const p = this.toTpl(e);
    this.ptrs.set(e.pointerId, p);
    const g = this.gesture;
    if (!g || this.sel < 0) return;
    const l = this.layers[this.sel];
    const W = this.tpl.w, H = this.tpl.h;
    if (g.kind === 'pinch' && this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()];
      const k = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(4, g.d0);
      l.s = clamp(g.s0 * k, 0.012, 0.4); l.w = clamp(g.w0 * k, 0.05, 1.5);
      l.r = this.snapAngle(g.r0 + ((Math.atan2(b.y - a.y, b.x - a.x) - g.a0) * 180) / Math.PI);
    } else if (g.kind === 'move') {
      let x = g.x0 + (p.x - g.p0.x) / W, y = g.y0 + (p.y - g.p0.y) / H;
      if (Math.abs(p.x - g.p0.x) + Math.abs(p.y - g.p0.y) > 2) g.moved = true;
      // snap to the middle
      this.snapX = Math.abs(x - 0.5) < 0.012; this.snapY = Math.abs(y - 0.5) < 0.012;
      if (this.snapX) x = 0.5; if (this.snapY) y = 0.5;
      l.x = clamp(x, -0.2, 1.2); l.y = clamp(y, -0.2, 1.2);
    } else if (g.kind === 'rs') {
      const d = Math.hypot(p.x - g.cx, p.y - g.cy), k = d / g.d0;
      l.s = clamp(g.s0 * k, 0.012, 0.4); l.w = clamp(g.w0 * k, 0.05, 1.5);
      l.r = this.snapAngle(g.r0 + ((Math.atan2(p.y - g.cy, p.x - g.cx) - g.a0) * 180) / Math.PI);
    } else if (g.kind === 'w') {
      // distance from the centre along the box's own x axis
      const dx = p.x - g.cx, dy = p.y - g.cy;
      const along = Math.abs(dx * Math.cos(g.a) + dy * Math.sin(g.a));
      l.w = clamp((along * 2) / W, 0.05, 1.5);
    }
    this.dirty = true;
    this.changed(false);
  }

  snapAngle(r) {
    let v = ((r + 180) % 360 + 360) % 360 - 180;
    for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(v - s) < 4) v = s;
    return Math.round(v * 10) / 10;
  }

  up(e) {
    this.ptrs.delete(e.pointerId);
    const g = this.gesture;
    if (this.ptrs.size === 0) {
      // a tap on a text (no movement): edit it
      if (g?.kind === 'move' && !g.moved && performance.now() - g.t < 300 && e.pointerType !== 'mouse') this.focusText();
      if (g && g.kind !== 'move' || g?.moved) this.changed(true);
      this.gesture = null; this.snapX = this.snapY = false; this.dirty = true;
    } else if (this.ptrs.size === 1 && g?.kind === 'pinch') this.gesture = null;
  }

  wheel(e) {
    if (this.sel < 0) return;
    e.preventDefault();
    const l = this.layers[this.sel];
    const k = Math.exp(-e.deltaY * 0.0015);
    if (e.shiftKey) l.r = this.snapAngle(l.r + e.deltaY * 0.1);
    else { l.s = clamp(l.s * k, 0.012, 0.4); l.w = clamp(l.w * k, 0.05, 1.5); }
    this.dirty = true;
    clearTimeout(this.wheelT);
    this.wheelT = setTimeout(() => { this.snapshot(); this.changed(true); }, 400);
  }

  key(e) {
    const tgt = e.target;
    const typing = tgt instanceof HTMLTextAreaElement || tgt instanceof HTMLInputElement;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'z' || e.key === 'Z') && !typing) { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return true; }
    if (mod && (e.key === 'y' || e.key === 'Y') && !typing) { e.preventDefault(); this.redo(); return true; }
    if (typing || this.sel < 0) return false;
    const l = this.layers[this.sel];
    const step = e.shiftKey ? 0.04 : 0.008;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(); return true; }
    if (e.key === 'Escape') { this.sel = -1; this.dirty = true; this.drawTools(); return true; }
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); this.snapshot(); l.x = clamp(l.x + mv[0], -0.2, 1.2); l.y = clamp(l.y + mv[1], -0.2, 1.2); this.dirty = true; this.changed(true); return true; }
    if (e.key === 'Tab' && this.layers.length) { e.preventDefault(); this.sel = (this.sel + (e.shiftKey ? -1 : 1) + this.layers.length) % this.layers.length; this.dirty = true; this.drawTools(); return true; }
    return false;
  }

  // ---------- edits ----------
  snapshot() {
    this.undoStack.push(JSON.stringify({ L: this.layers, s: this.sel }));
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack.length = 0;
    this.drawUndo();
  }
  restore(json) {
    const s = JSON.parse(json);
    this.layers = cleanLayers(s.L);
    this.sel = Math.min(s.s, this.layers.length - 1);
    this.dirty = true;
    this.drawTools();
    this.changed(true);
  }
  undo() { if (!this.undoStack.length) return; this.redoStack.push(JSON.stringify({ L: this.layers, s: this.sel })); this.restore(this.undoStack.pop()); this.app.sound.play('click'); }
  redo() { if (!this.redoStack.length) return; this.undoStack.push(JSON.stringify({ L: this.layers, s: this.sel })); this.restore(this.redoStack.pop()); this.app.sound.play('click'); }

  changed(commit) {
    if (commit && this.tpl) {
      const next = captionFrame(this.tpl, this.layers);
      if (next.h !== this.frame.h || next.top !== this.frame.top) this.fit();
    }
    if (commit) this.opts.onChange?.(this.layers, this.index);
    if (commit) this.drawUndo();
  }

  add(over = {}) {
    if (this.layers.length >= MAX_LAYERS) { this.app.toast(t('editor.tooMany'), 'warn'); return; }
    this.snapshot();
    const n = this.layers.length;
    const dy = this.tpl ? captionOffset(this.tpl) : 0.12;
    const edge = !this.layers.some((l) => l.y < 0) ? -dy : !this.layers.some((l) => l.y > 1) ? 1 + dy : null;
    const y = edge ?? (n === 2 ? 0.5 : Math.min(0.88, this.layers[n - 1].y + 0.16));
    this.layers.push(newLayer({ y, fit: edge !== null, w: 0.9, ...over }));
    this.sel = this.layers.length - 1;
    this.dirty = true;
    this.tab = 'text';
    this.drawTools();
    this.changed(true);
    this.focusText();
    this.app.sound.play('click');
  }
  addClassic() {
    if (this.layers.length + 2 > MAX_LAYERS) { this.app.toast(t('editor.tooMany'), 'warn'); return; }
    this.snapshot();
    const [a, b] = classicLayers();
    const dy = this.tpl ? captionOffset(this.tpl) : 0.12;
    a.y = -dy; b.y = 1 + dy;
    a.id = undefined; b.id = undefined;
    this.layers.push(a, b);
    this.sel = this.layers.length - 2;
    this.dirty = true; this.tab = 'text';
    this.drawTools(); this.changed(true); this.focusText();
  }
  remove() {
    if (this.sel < 0) return;
    this.snapshot();
    this.layers.splice(this.sel, 1);
    this.sel = Math.min(this.sel, this.layers.length - 1);
    this.dirty = true; this.drawTools(); this.changed(true);
  }
  duplicate() {
    if (this.sel < 0 || this.layers.length >= MAX_LAYERS) return;
    this.snapshot();
    const c = cleanLayer({ ...this.layers[this.sel], x: this.layers[this.sel].x + 0.03, y: this.layers[this.sel].y + 0.04 });
    this.layers.push(c); this.sel = this.layers.length - 1;
    this.dirty = true; this.drawTools(); this.changed(true);
  }
  toFront() {
    if (this.sel < 0) return;
    this.snapshot();
    const [l] = this.layers.splice(this.sel, 1);
    this.layers.push(l); this.sel = this.layers.length - 1;
    this.dirty = true; this.drawTools(); this.changed(true);
  }
  set(patch, commit = true) {
    if (this.sel < 0) return;
    if (commit) this.snapshot();
    Object.assign(this.layers[this.sel], patch);
    this.layers[this.sel] = cleanLayer(this.layers[this.sel]);
    ensureFonts([this.layers[this.sel]]).then(() => { this.dirty = true; });
    this.dirty = true;
    this.changed(true);
  }
  reset() {
    this.snapshot();
    this.layers = [];
    this.sel = -1;
    this.dirty = true; this.drawTools(); this.changed(true);
  }
  focusText() {
    setTimeout(() => { const ta = this.tools.querySelector('textarea'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 30);
  }

  // the layers with their final lines, as they go over the network
  layouts() {
    if (!this.tpl) return null;
    const ctx = this.canvas.getContext('2d');
    return this.layers.map((l) => { const lay = layoutLayer(ctx, l, this.tpl.w, this.tpl.h, { wrap: true }); return { lines: lay.lines, s: lay.s }; });
  }
  hasText() { return this.layers.some((l) => String(l.tx || '').trim()); }

  // ---------- tools ----------
  drawUndo() {
    if (this.undoBtn) this.undoBtn.disabled = !this.undoStack.length;
    if (this.redoBtn) this.redoBtn.disabled = !this.redoStack.length;
  }

  drawTools() {
    const tl = this.tools;
    if (tl.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA' && this.textFor === this.sel) { this.updateToolState(); return; }
    clear(tl);
    const tb = (ic, label, fn, attrs = {}) => h('button', { type: 'button', class: 'ma-tb', 'aria-label': label, title: label, html: icon(ic), onclick: fn, ...attrs });
    // top row: add texts, undo, redo, preview, reset
    this.undoBtn = tb('undo', t('editor.undo'), () => this.undo());
    this.redoBtn = tb('redo', t('editor.redo'), () => this.redo());
    tl.append(h('div', { class: 'ma-toolrow' },
      h('button', { type: 'button', class: 'ma-tb', onclick: () => this.add(), title: t('editor.addText') }, h('span', { html: icon('plus'), style: { display: 'contents' } }), t('editor.addText')),
      h('button', { type: 'button', class: 'ma-tb', onclick: () => this.addClassic(), title: t('editor.classic') }, t('editor.classic')),
      h('span', { class: 'ma-spacer' }),
      this.undoBtn, this.redoBtn,
      tb('eye', t('editor.preview'), () => this.preview()),
      tb('reset', t('editor.reset'), async () => { if (!this.layers.length) return; const { confirmDialog } = await import('./dialogs.js'); if (await confirmDialog(this.app, t('editor.reset'), t('editor.resetQ'), t('editor.reset'), true)) this.reset(); })));
    this.drawUndo();
    const l = this.layers[this.sel];
    const panel = h('div', { class: 'ma-panel' });
    tl.append(panel);
    if (!l) {
      panel.append(h('p', { class: 'ma-note', text: t('editor.empty') }), h('p', { class: 'ma-note ma-muted', text: t('editor.hint') }));
      if (this.layers.length) panel.append(this.layerList());
      this.textFor = -2;
      return;
    }
    // text field (always on top: on phones it sits above the keyboard)
    const ta = h('textarea', { class: 'ma-input', rows: '2', maxlength: '300', placeholder: t('editor.textPh'), 'aria-label': t('editor.text'), spellcheck: 'true', enterkeyhint: 'done' });
    ta.value = l.tx;
    this.textFor = this.sel;
    let typingSnap = false;
    ta.addEventListener('input', () => {
      if (!typingSnap) { this.snapshot(); typingSnap = true; }
      this.layers[this.sel].tx = ta.value.slice(0, 300);
      this.dirty = true;
      clearTimeout(this.typeT);
      this.typeT = setTimeout(() => { typingSnap = false; this.changed(true); }, 500);
      this.layerListEl && this.refreshLayerNames();
    });
    // only touch devices get a keyboard on the screen: there the canvas makes room for it
    ta.addEventListener('focus', () => { if (globalThis.matchMedia?.('(pointer: coarse)').matches) { this.app.root.classList.add('ma-kbd'); this.fit(); } });
    ta.addEventListener('blur', () => { setTimeout(() => { if (!this.tools.contains(document.activeElement)) { this.app.root.classList.remove('ma-kbd'); this.fit(); } }, 120); });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') ta.blur(); });
    panel.append(ta);
    // quick row: bold, italic, caps, align, delete
    const pressed = (b) => ({ 'aria-pressed': String(!!b) });
    panel.append(h('div', { class: 'ma-toolrow' },
      tb('bold', t('editor.bold'), () => { this.set({ b: !this.layers[this.sel].b }); this.drawTools(); }, pressed(l.b)),
      tb('italic', t('editor.italic'), () => { this.set({ i: !this.layers[this.sel].i }); this.drawTools(); }, pressed(l.i)),
      h('button', { type: 'button', class: 'ma-tb', 'aria-pressed': String(l.u), title: t('editor.upper'), onclick: () => { this.set({ u: !this.layers[this.sel].u }); this.drawTools(); }, text: 'AA' }),
      tb('alignL', t('editor.left'), () => { this.set({ a: 'l' }); this.drawTools(); }, pressed(l.a === 'l')),
      tb('alignC', t('editor.center'), () => { this.set({ a: 'c' }); this.drawTools(); }, pressed(l.a === 'c')),
      tb('alignR', t('editor.right'), () => { this.set({ a: 'r' }); this.drawTools(); }, pressed(l.a === 'r')),
      h('span', { class: 'ma-spacer' }),
      tb('dup', t('editor.duplicate'), () => this.duplicate()),
      tb('front', t('editor.front'), () => this.toFront()),
      tb('trash', t('editor.delete'), () => this.remove())));
    // tabs
    const tabs = h('div', { class: 'ma-tabs', role: 'tablist' });
    for (const [k, label] of [['text', t('editor.font')], ['style', t('editor.style')], ['layers', t('editor.layers')]]) {
      const b = h('button', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === k), text: label });
      b.addEventListener('click', () => { this.tab = k; this.drawTools(); });
      tabs.append(b);
    }
    const rest = h('div', { class: 'ma-ed-tools-rest', style: { display: 'grid', gap: '10px' } }, tabs);
    panel.append(rest);
    const slider = (label, key, lo, hi, step, fmt, scale = 1) => {
      const out = h('output', { text: fmt(l[key]) });
      const inp = h('input', { type: 'range', class: 'ma-range', min: String(lo), max: String(hi), step: String(step), value: String(l[key] * scale), 'aria-label': label });
      let snap = false;
      inp.addEventListener('input', () => { if (!snap) { this.snapshot(); snap = true; } const v = +inp.value / scale; this.layers[this.sel][key] = v; out.textContent = fmt(v); this.dirty = true; });
      inp.addEventListener('change', () => { snap = false; this.layers[this.sel] = cleanLayer(this.layers[this.sel]); this.changed(true); });
      return h('label', { class: 'ma-sliderline' }, h('span', { text: label }), inp, out);
    };
    if (this.tab === 'text') {
      const fl = h('div', { class: 'ma-fontlist', role: 'listbox', 'aria-label': t('editor.font') });
      for (const f of FONTS) {
        const b = h('button', { type: 'button', role: 'option', 'aria-pressed': String(l.f === f.id), 'aria-selected': String(l.f === f.id), style: { fontFamily: `"${f.css}", sans-serif` }, text: f.name });
        b.addEventListener('click', () => { this.set({ f: f.id }); this.drawTools(); });
        fl.append(b);
      }
      rest.append(fl, slider(t('editor.size'), 's', 1.2, 40, 0.1, (v) => `${Math.round(v * 100)}`, 100), slider(t('editor.width'), 'w', 5, 150, 1, (v) => `${Math.round(v * 100)}%`, 100), slider(t('editor.rotate'), 'r', -180, 180, 1, (v) => `${Math.round(v)}°`));
    } else if (this.tab === 'style') {
      const swatches = (key) => {
        const row = h('div', { class: 'ma-swatches' });
        for (const c of SWATCHES) {
          const b = h('button', { type: 'button', 'aria-label': c, 'aria-pressed': String(l[key] === c), style: { background: c } });
          b.addEventListener('click', () => { this.set({ [key]: c }); this.drawTools(); });
          row.append(b);
        }
        const custom = h('input', { type: 'color', value: l[key], 'aria-label': t('editor.custom'), title: t('editor.custom') });
        custom.addEventListener('change', () => { this.set({ [key]: custom.value }); this.drawTools(); });
        row.append(custom);
        return row;
      };
      rest.append(h('div', { class: 'ma-field' }, h('span', { text: t('editor.colour') }), swatches('c')),
        h('div', { class: 'ma-field' }, h('span', { text: t('editor.outline') }), swatches('sc')),
        slider(t('editor.outlineW'), 'sw', 0, 30, 1, (v) => `${Math.round(v * 100)}`, 100),
        slider(t('editor.shadow'), 'sh', 0, 100, 1, (v) => `${Math.round(v * 100)}%`, 100),
        slider(t('editor.opacity'), 'o', 10, 100, 1, (v) => `${Math.round(v * 100)}%`, 100));
    } else rest.append(this.layerList());
    this.updateToolState();
  }

  layerList() {
    const box = h('div', { class: 'ma-layers', role: 'listbox', 'aria-label': t('editor.layers') });
    this.layerListEl = box;
    this.layers.forEach((l, i) => {
      const b = h('button', { type: 'button', role: 'option', 'aria-pressed': String(i === this.sel), 'aria-selected': String(i === this.sel) },
        h('span', { style: { fontFamily: `"${fontOf(l.f).css}"`, color: l.c, textShadow: `0 0 2px ${l.sc}` }, text: 'Aa' }), h('span', { text: l.tx.trim() || t('editor.layerN', i + 1) }));
      b.addEventListener('click', () => { this.sel = i; this.dirty = true; this.tab = 'text'; this.drawTools(); });
      box.append(b);
    });
    return box;
  }
  refreshLayerNames() {
    const kids = this.layerListEl?.children || [];
    this.layers.forEach((l, i) => { const s = kids[i]?.lastChild; if (s) s.textContent = l.tx.trim() || t('editor.layerN', i + 1); });
  }
  updateToolState() { this.drawUndo(); }

  preview() {
    if (!this.tpl) return;
    this.previewing = true;
    const c = h('canvas');
    const W = this.tpl.w, H = this.tpl.h;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const layers = this.layers.filter((l) => l.tx.trim());
    const frame = captionFrame(this.tpl, layers);
    c.width = W * scale; c.height = frame.h * scale;
    const wrap = h('div', { class: 'ma-preview', role: 'dialog', 'aria-label': t('editor.preview') }, c);
    const ctx = c.getContext('2d');
    let raf = 0;
    const t0 = performance.now();
    const draw = (now) => {
      if (!wrap.isConnected) return;
      beginFrame(ctx, this.tpl, frame);
      drawMeme(ctx, this.tpl, this.tpl.frameAt(now - t0), layers, W, H, { wrap: true });
      if (this.tpl.animated) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const close = () => { cancelAnimationFrame(raf); wrap.remove(); this.previewing = false; this.dirty = true; };
    wrap.addEventListener('click', close);
    wrap.addEventListener('ma-close', close);
    this.ac.signal.addEventListener('abort', close, { once: true });
    this.app.root.append(wrap);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ac.abort();
    this.ro?.disconnect();
    clearTimeout(this.typeT); clearTimeout(this.wheelT);
    this.app.root.classList.remove('ma-kbd');
  }
}
