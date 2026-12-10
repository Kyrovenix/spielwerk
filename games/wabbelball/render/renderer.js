// Draws one frame: beach (cached layers), shadows, net, figures, ball, particles, foreground.
// The field keeps its 4:3 proportions on every screen; wider or taller screens show more beach
// around it, never more of the field. The ball is only drawn inside the field (y ≥ 0); above the
// top edge a marker shows where it is, the same for everyone.
import { Scene, LOOKS } from './scene.js';
import { drawBlob } from './blob.js';
import { drawBall } from './ball.js';
import { Particles } from './particles.js';
import { BALL_R, BLOB_GROUND_Y, FIELD_W, FIELD_H } from '../core/constants.js';

export const QUALITIES = {
  low: { dpr: 1, particles: 0.4, anim: false, shadows: 'simple', res: 0.85 },
  medium: { dpr: 1.5, particles: 0.8, anim: true, shadows: 'soft', res: 1 },
  high: { dpr: 2, particles: 1, anim: true, shadows: 'soft', res: 1 },
  ultra: { dpr: 3, particles: 1.4, anim: true, shadows: 'soft', res: 1.25 },
};

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.scene = new Scene('classic');
    this.particles = new Particles(520);
    this.quality = 'high';
    this.opts = { anim: true, parallax: true, particles: 1, shadows: true, calm: false, markers: true };
    this.W = 1; this.H = 1; this.dpr = 1; this.s = 1; this.ox = 0; this.oy = 0;
    this.vignette = null;
  }

  setQuality(q) {
    this.quality = QUALITIES[q] ? q : 'high';
    this.particles.setLevel(this.opts.particles * QUALITIES[this.quality].particles);
    this.resize(this.W, this.H, this.devDpr, this.layout);
  }
  setOptions(o) {
    Object.assign(this.opts, o);
    this.particles.setLevel(this.opts.particles * QUALITIES[this.quality].particles);
  }
  setMap(id) { this.scene.setMap(id); this.scene.key = ''; this.prepare(); }
  get look() { return LOOKS[this.scene.id]; }

  // layout: { top, bottom } free space in CSS px kept for controls (portrait phones)
  resize(W, H, dpr = 1, layout = { top: 0, bottom: 0, align: 'center' }) {
    this.devDpr = dpr;
    this.layout = layout;
    const Q = QUALITIES[this.quality];
    this.W = Math.max(1, W); this.H = Math.max(1, H);
    this.dpr = Math.min(dpr, Q.dpr) * Q.res;
    const avH = Math.max(50, this.H - layout.top - layout.bottom);
    this.s = Math.min(this.W / FIELD_W, avH / FIELD_H);
    this.ox = (this.W - FIELD_W * this.s) / 2;
    this.oy = layout.align === 'top' ? layout.top : layout.top + (avH - FIELD_H * this.s) / 2;
    const pw = Math.round(this.W * this.dpr), ph = Math.round(this.H * this.dpr);
    if (this.cv.width !== pw || this.cv.height !== ph) { this.cv.width = pw; this.cv.height = ph; }
    this.vignette = null;
    this.prepare();
  }

  prepare() {
    const s = this.s;
    this.scene.build({ x0: -this.ox / s, y0: -this.oy / s, x1: (this.W - this.ox) / s, y1: (this.H - this.oy) / s, res: s * this.dpr }, this.quality);
  }

  // world → CSS px of the page (for labels placed over the canvas)
  toScreen(x, y, cam = { x: 400, y: 300, z: 1 }) {
    const s = this.s * cam.z;
    return [this.ox + FIELD_W / 2 * this.s + (x - cam.x) * s, this.oy + FIELD_H / 2 * this.s + (y - cam.y) * s];
  }
  fieldRect() { return { x: this.ox, y: this.oy, w: FIELD_W * this.s, h: FIELD_H * this.s }; }

  apply(cam, f) {
    const z = 1 + (cam.z - 1) * f;
    const cx = 400 + (cam.x - 400) * f, cy = 300 + (cam.y - 300) * f;
    const k = this.dpr * this.s * z;
    this.ctx.setTransform(k, 0, 0, k, this.dpr * (this.ox + 400 * this.s) - cx * k, this.dpr * (this.oy + 300 * this.s) - cy * k);
  }

  draw(f) {
    const ctx = this.ctx, L = this.look, o = this.opts, t = f.t;
    const cam = f.cam || { x: 400, y: 300, z: 1 };
    const anim = o.anim && QUALITIES[this.quality].anim && !o.calm;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = L.sky[0][1];
    ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    // background with a very small parallax drift towards the ball
    const par = o.parallax && !o.calm && f.ball ? (400 - f.ball.x) * 0.012 : 0;
    this.apply(cam, 0.55);
    this.scene.drawBack(ctx, t, par, { anim });
    this.apply(cam, 1);
    this.scene.drawGround(ctx, t, { anim });
    // shadows on the sand
    if (o.shadows) {
      ctx.fillStyle = L.shadow;
      for (const b of f.blobs) {
        const k = 1 - Math.min(0.65, Math.max(0, (BLOB_GROUND_Y - b.y) / 280));
        ctx.globalAlpha = k;
        ctx.beginPath(); ctx.ellipse(b.x + 3, 501, 36 * k, 7 * k, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (f.ball && f.ball.visible !== false && f.ball.y < 520) {
        const h = Math.max(0, 468.5 - f.ball.y), k = 1 - Math.min(0.78, h / 520);
        ctx.globalAlpha = k * (f.ball.y < 0 ? 0.6 : 1);
        ctx.beginPath(); ctx.ellipse(f.ball.x + 2, 501, 27 * k, 5.5 * k, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (f.overlay) f.overlay(ctx, t);
    this.scene.drawNet(ctx, t, f.netWobble || 0);
    // figures
    const res = this.s * this.dpr * cam.z * 1.05;
    for (let i = 0; i < f.blobs.length; i++) {
      const b = f.blobs[i], c = f.cos[i];
      if (!b || !c) continue;
      drawBlob(ctx, b.x, b.y, f.looks[i], c.skin, c.color, res, { calm: o.calm });
      if (o.markers && f.markers?.[i]) this.marker(ctx, b.x, b.y - 66 + Math.min(0, f.looks[i].hop * 0.5), f.markers[i], c);
    }
    // ball (only inside the field)
    if (f.ball && f.ball.visible !== false) {
      ctx.save();
      ctx.beginPath(); ctx.rect(-200, 0, FIELD_W + 400, 700); ctx.clip();
      if (!f.ball.live) ctx.globalAlpha = 0.92;
      drawBall(ctx, f.ball.x, f.ball.y, f.ball.rot, f.ballDesign, this.s * this.dpr * cam.z * 1.05, { dark: !!L.lit || this.scene.id === 'sunset', squash: f.squash });
      ctx.restore();
      if (f.ball.y < -BALL_R * 0.6 && this.opts.indicator !== false) this.indicator(ctx, f.ball, f.ballDesign);
    }
    this.particles.draw(ctx);
    this.scene.drawFront(ctx, t, this, { anim, quality: this.quality });
    // light of the beach on everything
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (L.ambient) { ctx.fillStyle = L.ambient; ctx.fillRect(0, 0, this.cv.width, this.cv.height); }
    this.drawVignette(ctx);
    if (f.fade) { ctx.fillStyle = `rgba(6,10,18,${f.fade})`; ctx.fillRect(0, 0, this.cv.width, this.cv.height); }
  }

  marker(ctx, x, y, text, c) {
    ctx.save();
    ctx.font = '700 12px Archivo, system-ui, sans-serif';
    const w = Math.max(18, ctx.measureText(text).width + 12);
    ctx.fillStyle = 'rgba(8,14,24,0.62)';
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 10, w, 18, 9); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 4, y + 8); ctx.lineTo(x + 4, y + 8); ctx.lineTo(x, y + 13); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // ball above the top edge: a small arrow, smaller the higher the ball is
  indicator(ctx, b, design) {
    const h = -b.y, k = Math.max(0.45, 1 - h / 700);
    ctx.save();
    ctx.translate(b.x, 14);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(8,14,24,0.55)';
    ctx.beginPath(); ctx.arc(0, 4, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(8, 6); ctx.lineTo(-8, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawVignette(ctx) {
    if (!this.vignette) {
      const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(this.cv.width, this.cv.height) : Object.assign(document.createElement('canvas'), { width: this.cv.width, height: this.cv.height });
      const g = c.getContext('2d'), W = this.cv.width, H = this.cv.height;
      const gr = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${this.look.lit ? 0.45 : 0.22})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // the beach beside the field is a little darker: the field is what matters
      const fx = this.ox * this.dpr, fw = FIELD_W * this.s * this.dpr;
      g.fillStyle = 'rgba(0,0,0,0.12)';
      if (fx > 2) { g.fillRect(0, 0, fx, H); g.fillRect(fx + fw, 0, W - fx - fw, H); }
      this.vignette = c;
    }
    ctx.drawImage(this.vignette, 0, 0);
  }
}
