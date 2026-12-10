// Canvas renderer. The playfield art below the balls and the ramps above them are painted
// once per size into two offscreen layers; every frame draws those two images plus the
// moving parts: lit inserts, bumper caps, targets, flippers, the plunger, the balls (with
// shadow, rolling texture and a short motion trail when fast), particles and score popups.
// Positions are interpolated between the last two physics ticks.
import { paintBase, paintOver, insertShape, hexA, FONT, roundRect, postAt, saucerHole } from './art.js';
import { BALL_R } from './engine.js';

export const SKINS = {
  chrome: { name: 'Chrom', c: ['#ffffff', '#d7dce6', '#7d8596', '#2a2f3a'] },
  gold: { name: 'Gold', c: ['#fffbe6', '#ffd75e', '#b07a12', '#3d2604'] },
  neon: { name: 'Neon', c: ['#ffffff', '#9ff6ff', '#21b6d6', '#05343d'], glow: '#21e6ff' },
  black: { name: 'Schwarzchrom', c: ['#d8dde8', '#5d6474', '#1c1f27', '#050608'] },
  plasma: { name: 'Plasma', c: ['#ffffff', '#ff9af5', '#a63bff', '#24063d'], glow: '#ff3df2' },
  racing: { name: 'Rennrot', c: ['#ffffff', '#ff8a8a', '#d4141f', '#3a0306'], stripe: true },
};

// fixed marks on the ball that show its rotation
const SPECKS = [[0.3, 0.2, 0.93], [-0.5, 0.6, 0.62], [0.7, -0.5, 0.5], [-0.2, -0.85, 0.48], [0.1, 0.9, -0.43], [-0.8, -0.1, -0.6], [0.6, 0.4, -0.7]];

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.q = { dpr: 2, sparks: 1, trail: true, glow: true };
    this.parts = []; this.pops = []; this.rings = []; this.banner = null;
    this.flashA = 0; this.flashC = '#fff';
    this.shake = 0;
    this.glowCache = new Map(); this.ballCache = new Map();
    this.trails = new Map();
    this.skin = 'chrome'; this.trailOn = false; this.night = false;
  }

  setQuality(level) {
    const dpr = window.devicePixelRatio || 1;
    this.q = level === 'low' ? { dpr: Math.min(dpr, 1), sparks: 0.4, trail: false, glow: false }
      : level === 'medium' ? { dpr: Math.min(dpr, 1.5), sparks: 0.7, trail: true, glow: true }
        : { dpr: Math.min(dpr, 2), sparks: 1, trail: true, glow: true };
    this.level = level;
  }

  setTable(T) { this.T = T; this.base = null; this.trails.clear(); this.parts.length = 0; this.pops.length = 0; this.rings.length = 0; }

  // css size of the canvas and where the table goes in it (css px)
  layout(cssW, cssH, rect) {
    const d = this.q.dpr;
    this.cssW = cssW; this.cssH = cssH; this.rect = rect;
    this.s = rect.w / 540;
    const W = Math.round(cssW * d), H = Math.round(cssH * d);
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    this.cv.style.width = cssW + 'px'; this.cv.style.height = cssH + 'px';
    this.bake();
  }

  bake() {
    if (!this.T || !this.rect) return;
    const d = this.q.dpr, k = this.s * d;
    const mk = () => { const c = document.createElement('canvas'); c.width = Math.ceil(540 * k); c.height = Math.ceil(1080 * k); return c; };
    this.base = mk(); this.over = mk();
    let c = this.base.getContext('2d');
    c.scale(k, k);
    paintBase(c, this.T);
    c = this.over.getContext('2d');
    c.scale(k, k);
    paintOver(c, this.T);
    this.ballCache.clear();
  }

  // ---------- sprites ----------
  glow(color) {
    let g = this.glowCache.get(color);
    if (g) return g;
    g = document.createElement('canvas'); g.width = g.height = 64;
    const c = g.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, hexA(color, 0.9)); gr.addColorStop(0.25, hexA(color, 0.45)); gr.addColorStop(1, hexA(color, 0));
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    this.glowCache.set(color, g);
    return g;
  }
  ballSprite(skin) {
    const key = skin + ':' + this.s;
    let b = this.ballCache.get(key);
    if (b) return b;
    const S = SKINS[skin] || SKINS.chrome, px = Math.ceil(BALL_R * 2 * this.s * this.q.dpr * 1.4) + 2;
    b = document.createElement('canvas'); b.width = b.height = px;
    const c = b.getContext('2d'), r = px / 2 - 1;
    const g = c.createRadialGradient(px / 2 - r * 0.35, px / 2 - r * 0.4, r * 0.05, px / 2, px / 2, r);
    g.addColorStop(0, S.c[0]); g.addColorStop(0.25, S.c[1]); g.addColorStop(0.75, S.c[2]); g.addColorStop(1, S.c[3]);
    c.fillStyle = g; c.beginPath(); c.arc(px / 2, px / 2, r, 0, Math.PI * 2); c.fill();
    // reflection of the playfield and the cabinet: a dark band and a bright rim at the bottom
    c.save(); c.beginPath(); c.arc(px / 2, px / 2, r, 0, Math.PI * 2); c.clip();
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(px / 2, px / 2 + r * 0.15, r * 1.1, r * 0.22, -0.2, 0, Math.PI * 2); c.fill();
    const rim = c.createLinearGradient(0, px / 2 + r * 0.4, 0, px / 2 + r);
    rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(1, 'rgba(255,255,255,0.35)');
    c.fillStyle = rim; c.fillRect(0, px / 2, px, px / 2);
    if (S.stripe) { c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(px / 2 - r * 0.18, 0, r * 0.36, px); }
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.ellipse(px / 2 - r * 0.35, px / 2 - r * 0.42, r * 0.22, r * 0.14, -0.6, 0, Math.PI * 2); c.fill();
    this.ballCache.set(key, b);
    return b;
  }

  // ---------- effects from the game ----------
  effect(f, T) {
    if (f.type === 'sparks') {
      const n = Math.round(f.n * this.q.sparks);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = (120 + Math.random() * 380) * f.sp;
        this.parts.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.25 + Math.random() * 0.35, c: f.color });
      }
      this.rings.push({ x: f.x, y: f.y, t: 0, c: f.color });
    } else if (f.type === 'popup') {
      if (this.pops.length > 14) this.pops.shift();
      this.pops.push({ text: f.text, x: f.x ?? 253, y: f.y ?? 470, t: 0, c: f.color || T.theme.text });
    } else if (f.type === 'flash') { this.flashA = Math.max(this.flashA, 0.35 * f.k); this.flashC = f.color; this.shake = Math.max(this.shake, 3 * f.k); }
    else if (f.type === 'msg' && f.big) this.banner = { text: f.text, sub: f.sub, t: 0, life: Math.max(1.4, f.t) };
    else if (f.type === 'jackpot') {
      for (let i = 0; i < 40 * this.q.sparks; i++) {
        const a = Math.random() * Math.PI * 2, v = 200 + Math.random() * 600;
        this.parts.push({ x: f.x ?? 253, y: f.y ?? 400, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.6 + Math.random() * 0.6, c: Math.random() < 0.5 ? '#ffe14d' : T.theme.accent });
      }
    } else if (f.type === 'combo') this.pops.push({ text: `COMBO ×${f.n}`, x: 253, y: 560, t: 0, c: T.theme.accent2, big: true });
  }

  // ---------- frame ----------
  draw(g, alpha, dt, view = {}) {
    const ctx = this.ctx, T = this.T, R = this.rect, d = this.q.dpr, s = this.s;
    if (!T || !this.base) return;
    const W = g.world, th = T.theme, now = W.t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    // table shake from nudges and big hits
    W.nudgeX *= Math.exp(-dt * 12); W.nudgeY *= Math.exp(-dt * 12);
    this.shake *= Math.exp(-dt * 10);
    const sx = (W.nudgeX + (Math.random() - 0.5) * this.shake) * s, sy = (W.nudgeY + (Math.random() - 0.5) * this.shake) * s;
    const ox = (R.x + sx) * d, oy = (R.y + sy) * d;
    ctx.drawImage(this.base, Math.round(ox), Math.round(oy));
    const k = s * d;
    ctx.setTransform(k, 0, 0, k, ox, oy);
    if (this.night) { ctx.fillStyle = 'rgba(0, 0, 12, 0.42)'; ctx.fillRect(0, 0, 540, 1080); }

    // inserts
    const attract = g.state === 'attract' || g.state === 'over';
    const lampOn = (id, L) => {
      if (attract) return Math.sin(now * 5 - (L.y || 0) * 0.018 + (L.x || 0) * 0.004) > 0.35;
      const st = g.lamp.get(id) || 0;
      return st === 1 || (st === 2 && now * 2.2 % 1 < 0.55) || (st === 3 && now * 6 % 1 < 0.5);
    };
    ctx.globalCompositeOperation = 'source-over';
    for (const L of T.lamps) if (lampOn(L.id, L)) insertShape(ctx, L, true, 1);
    if (this.q.glow) {
      ctx.globalCompositeOperation = 'lighter';
      for (const L of T.lamps) if (lampOn(L.id, L)) { const r = (L.shape === 'shoot' ? 50 : (L.size || 9) * 3.2); ctx.drawImage(this.glow(L.color), L.x - r, L.y - r, r * 2, r * 2); }
      ctx.globalCompositeOperation = 'source-over';
    }
    // rollovers lit
    for (const r of T.rollovers) {
      const on = lampOn(r.id, r);
      if (!on && !(r.flash > 0)) continue;
      ctx.drawImage(this.glow(th.accent2), r.x - 22, r.y - 22, 44, 44);
      ctx.strokeStyle = th.accent2; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(r.x, r.y, 15, 0, Math.PI * 2); ctx.stroke();
    }
    for (const r of T.rollovers) if (r.flash > 0) r.flash = Math.max(0, r.flash - dt * 4);

    // hidden holes appear when they open
    for (const sc of T.saucers) if (sc.hidden && sc.enabled) saucerHole(ctx, sc, th);
    // saucers
    for (const sc of T.saucers) {
      const lit = sc.flash > 0 || lampOn(sc.id, sc);
      if (!lit) continue;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.glow(th.accent), sc.x - 34, sc.y - 34, 68, 68);
      ctx.globalCompositeOperation = 'source-over';
    }
    // magnets
    for (const m of T.magnets) {
      if (m.level < 0.05) continue;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = m.level;
      for (let i = 0; i < 3; i++) {
        const rr = ((now * 40 + i * 30) % 90);
        ctx.strokeStyle = hexA(th.accent2, (1 - rr / 90) * 0.6); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(m.x, m.y, 90 - rr, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    // kickback
    for (const kb of T.kickbacks || []) if (kb.lit) { ctx.drawImage(this.glow('#3dff8a'), kb.hold[0] - 20, kb.hold[1] - 6, 40, 40); }

    // targets
    for (const t of T.targets) this.target(ctx, t, th, lampOn);
    // spinners
    for (const sp of T.spinners) this.spinner(ctx, sp, th);
    // gates
    for (const gt of T.gates) this.gate(ctx, gt, th);
    // doors and movers
    for (const dr of T.doors || []) this.door(ctx, dr, th);
    for (const m of T.movers) this.mover(ctx, m, th, alpha);
    // posts that rise out of the playfield (ball savers)
    for (const p of T.posts) if (p.toggle && p.body.enabled) {
      if (this.q.glow) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(this.glow(th.accent2), p.x - 26, p.y - 26, 52, 52); ctx.globalCompositeOperation = 'source-over'; }
      postAt(ctx, p.x, p.y, p.r, th);
    }
    // bumpers
    for (const b of T.bumpers) this.bumper(ctx, b, th, lampOn(b.id, b), now);
    // slingshot rubber flash
    for (const sl of T.slings) {
      if (sl.flash <= 0) continue;
      const a = sl.pts[sl.face], b = sl.pts[(sl.face + 1) % sl.pts.length];
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexA(th.accent, sl.flash); ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.restore();
    }
    // flippers and plunger
    for (const f of W.flippers) this.flipper(ctx, f, th, alpha);
    this.plunger(ctx, W.plunger, alpha, th, view.plungeHint);

    // balls on the playfield, then the ramps, then balls on ramps
    const balls = W.balls;
    for (const b of balls) if (!(b.ramp || b.h > 0.5)) this.ball(ctx, b, alpha, dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.over, Math.round(ox), Math.round(oy));
    ctx.setTransform(k, 0, 0, k, ox, oy);
    for (const b of balls) if (b.ramp || b.h > 0.5) this.ball(ctx, b, alpha, dt);
    for (const id of [...this.trails.keys()]) if (!balls.some((b) => b.id === id)) this.trails.delete(id);

    this.effects(ctx, dt, th);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  target(ctx, t, th, lampOn) {
    const dx = t.b[0] - t.a[0], dy = t.b[1] - t.a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    const c = t.color || th.accent;
    if (t.drop && t.down) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath(); ctx.moveTo(t.a[0], t.a[1]); ctx.lineTo(t.b[0], t.b[1]); ctx.lineTo(t.b[0] - nx * 4, t.b[1] - ny * 4); ctx.lineTo(t.a[0] - nx * 4, t.a[1] - ny * 4); ctx.closePath(); ctx.fill();
      return;
    }
    const lit = lampOn(t.id, t);
    const depth = t.drop ? 7 : 5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(t.a[0] + nx * 1.5, t.a[1] + ny * 1.5); ctx.lineTo(t.b[0] + nx * 1.5, t.b[1] + ny * 1.5);
    ctx.lineTo(t.b[0] - nx * depth, t.b[1] - ny * depth); ctx.lineTo(t.a[0] - nx * depth, t.a[1] - ny * depth); ctx.closePath();
    const gr = ctx.createLinearGradient(t.a[0] + nx * 2, t.a[1] + ny * 2, t.a[0] - nx * depth, t.a[1] - ny * depth);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, lit || t.flash > 0 ? '#ffffff' : c); gr.addColorStop(1, hexA(c, 0.6));
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.restore();
    if ((lit || t.flash > 0) && this.q.glow) {
      ctx.globalCompositeOperation = 'lighter';
      const mx = (t.a[0] + t.b[0]) / 2 + nx * 6, my = (t.a[1] + t.b[1]) / 2 + ny * 6;
      ctx.drawImage(this.glow(c), mx - 22, my - 22, 44, 44);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  spinner(ctx, sp, th) {
    const ax = sp.a[0], ay = sp.a[1], bx = sp.b[0], by = sp.b[1];
    const w = Math.abs(Math.cos(sp.ang)) * 9 + 1.2;
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    ctx.save();
    ctx.fillStyle = Math.cos(sp.ang) > 0 ? '#e8edf7' : '#9aa3b6';
    ctx.beginPath();
    ctx.moveTo(ax + nx * w, ay + ny * w); ctx.lineTo(bx + nx * w, by + ny * w); ctx.lineTo(bx, by); ctx.lineTo(ax, ay); ctx.closePath(); ctx.fill();
    ctx.fillStyle = hexA(th.accent2, 0.8); ctx.fillRect(Math.min(ax, bx) + l * 0.3, Math.min(ay, by) + Math.min(0, ny * w), l * 0.4, Math.abs(ny * w) || 2);
    ctx.strokeStyle = '#d6dbe6'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.restore();
  }

  gate(ctx, gt) {
    const sw = gt.swing || 0;
    ctx.save();
    ctx.strokeStyle = '#d6dbe6'; ctx.lineWidth = 2;
    const mx = (gt.a[0] + gt.b[0]) / 2, my = (gt.a[1] + gt.b[1]) / 2;
    ctx.globalAlpha = 1 - sw * 0.5;
    ctx.beginPath(); ctx.moveTo(gt.a[0], gt.a[1]); ctx.lineTo(gt.b[0], gt.b[1]); ctx.stroke();
    ctx.lineWidth = 1; ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.moveTo(gt.a[0], gt.a[1]); ctx.lineTo(mx - 2 * sw, my - 6 * sw); ctx.lineTo(gt.b[0], gt.b[1]); ctx.stroke();
    ctx.restore();
  }

  door(ctx, dr, th) {
    const k = dr.open;
    if (k >= 0.99) return;
    ctx.save();
    ctx.globalAlpha = 1 - k * 0.8;
    ctx.lineCap = 'round';
    ctx.strokeStyle = dr.color || '#8a7a5a'; ctx.lineWidth = 9 * (1 - k * 0.6);
    ctx.beginPath(); dr.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
    ctx.strokeStyle = hexA(th.accent, 0.8); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  mover(ctx, m, th) {
    const c = m.color || th.accent;
    ctx.save();
    if (m.body) {
      const x = m.body.x, y = m.body.y;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(x + 2, y + 4, m.r + 1, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(x - m.r * 0.3, y - m.r * 0.3, 1, x, y, m.r);
      g.addColorStop(0, '#fff'); g.addColorStop(0.4, m.flash > 0 ? '#fff' : c); g.addColorStop(1, hexA(c, 0.5));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, m.r, 0, Math.PI * 2); ctx.fill();
      if (m.icon) { ctx.font = `900 ${m.r}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillText(m.icon, x, y + 1); }
    } else {
      const pts = m.segs.map((sg) => [sg.ax, sg.ay]);
      if (!m.closed) pts.push([m.segs[m.segs.length - 1].bx, m.segs[m.segs.length - 1].by]);
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      if (m.closed) { ctx.closePath(); ctx.fillStyle = m.flash > 0 ? '#fff' : c; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke(); }
      else { ctx.lineCap = 'round'; ctx.strokeStyle = m.flash > 0 ? '#fff' : c; ctx.lineWidth = 8; ctx.stroke(); }
    }
    ctx.restore();
  }

  bumper(ctx, b, th, lit, now) {
    const f = b.flash || 0, c = b.color || th.accent, r = b.r;
    // the ring pulls down when it fires
    const ring = r * (1 - f * 0.08);
    ctx.save();
    ctx.fillStyle = hexA(c, 0.25 + f * 0.5);
    ctx.beginPath(); ctx.arc(b.x, b.y, r - 1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#dfe5f0'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(b.x, b.y, ring - 2, 0, Math.PI * 2); ctx.stroke();
    // cap
    const cr = r * 0.72;
    const g = ctx.createRadialGradient(b.x - cr * 0.35, b.y - cr * 0.4, cr * 0.1, b.x, b.y, cr);
    const on = lit || f > 0.05;
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, on ? c : hexA(c, 0.75)); g.addColorStop(1, on ? hexA(c, 0.9) : hexA(c, 0.35));
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(b.x + 2, b.y + 3, cr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, cr, 0, Math.PI * 2); ctx.fill();
    if (b.icon) { ctx.font = `900 ${Math.round(cr * 0.9)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(10, 6, 24, 0.7)'; ctx.fillText(b.icon, b.x, b.y + 1); }
    if (b.ringed) { ctx.strokeStyle = 'rgba(255, 230, 170, 0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(b.x, b.y, cr * 1.45, cr * 0.4, -0.35, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    if ((on || f > 0) && this.q.glow) {
      ctx.globalCompositeOperation = 'lighter';
      const gr = r * (1.9 + f * 1.2);
      ctx.globalAlpha = 0.55 + f * 0.45 + (lit ? Math.sin(now * 6) * 0.1 : 0);
      ctx.drawImage(this.glow(c), b.x - gr, b.y - gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  flipper(ctx, f, th, alpha) {
    const a = f.pa0 != null ? f.pa0 + (f.a - f.pa0) * alpha : f.a;
    ctx.save();
    ctx.translate(f.x, f.y);
    // shadow
    ctx.save(); ctx.translate(2, 4); ctx.rotate(a); this.flipperPath(ctx, f); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill(); ctx.restore();
    ctx.rotate(a);
    this.flipperPath(ctx, f);
    const g = ctx.createLinearGradient(0, -f.r1, 0, f.r1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#e4e8f2'); g.addColorStop(1, '#9aa1b2');
    ctx.fillStyle = g; ctx.fill();
    // rubber
    ctx.strokeStyle = f.enabled ? (th.flipper || th.accent) : '#555'; ctx.lineWidth = 3.2; ctx.stroke();
    // pivot screw
    ctx.fillStyle = '#c4cad6'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a6070'; ctx.fillRect(-3, -0.8, 6, 1.6);
    ctx.restore();
  }
  flipperPath(ctx, f) {
    const s = f.ss, c = f.cc;
    ctx.beginPath();
    ctx.moveTo(f.r1 * s, -f.r1 * c);
    ctx.lineTo(f.len + f.r2 * s, -f.r2 * c);
    ctx.arc(f.len, 0, f.r2, Math.atan2(-c, s), Math.atan2(c, s));
    ctx.lineTo(f.r1 * s, f.r1 * c);
    ctx.arc(0, 0, f.r1, Math.atan2(c, s), Math.atan2(-c, s));
    ctx.closePath();
  }

  plunger(ctx, P, alpha, th, hint) {
    if (!P) return;
    const y = P.py0 != null ? P.py0 + (P.y - P.py0) * alpha : P.y;
    ctx.save();
    // spring
    ctx.strokeStyle = '#9aa3b6'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    const top = y + 8, bot = 1074, n = 9;
    for (let i = 0; i <= n; i++) { const yy = top + ((bot - top) * i) / n; ctx.lineTo(i % 2 ? 503 : 521, yy); }
    ctx.stroke();
    // rod and tip
    ctx.fillStyle = '#c8cfdb'; ctx.fillRect(509, y + 2, 6, 1080 - y);
    const g = ctx.createLinearGradient(498, 0, 526, 0);
    g.addColorStop(0, '#5c6372'); g.addColorStop(0.5, '#eef2f8'); g.addColorStop(1, '#5c6372');
    ctx.fillStyle = g; ctx.beginPath(); roundRect(ctx, 498, y - 1, 28, 10, 3); ctx.fill();
    // charge meter next to the lane
    if (P.charging || hint) {
      const k = P.charging ? P.pull : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(533, 900, 5, 120);
      const cg = ctx.createLinearGradient(0, 1020, 0, 900);
      cg.addColorStop(0, '#3dff8a'); cg.addColorStop(0.6, '#ffe14d'); cg.addColorStop(1, '#ff3b3b');
      ctx.fillStyle = cg; ctx.fillRect(533, 1020 - 120 * k, 5, 120 * k);
    }
    ctx.restore();
  }

  ball(ctx, b, alpha, dt) {
    let x = b.px + (b.x - b.px) * alpha, y = b.py + (b.y - b.py) * alpha;
    const h = b.ph + (b.h - b.ph) * alpha;
    const held = b.held;
    if (held && held.hidden && held.k >= 1) return;
    let sc = 1 + h / 240;
    if (held && held.kind === 'saucer') sc *= 1 - Math.min(1, held.k) * 0.25;
    const r = BALL_R * sc;
    // trail at speed
    if (this.q.trail) {
      let tr = this.trails.get(b.id);
      if (!tr) { tr = []; this.trails.set(b.id, tr); }
      tr.push([x, y]);
      if (tr.length > (this.trailOn ? 14 : 6)) tr.shift();
      const sp = b.speed;
      if ((sp > 1800 || this.trailOn) && tr.length > 2) {
        const S = SKINS[this.skin] || SKINS.chrome;
        ctx.save(); ctx.lineCap = 'round';
        for (let i = 1; i < tr.length; i++) {
          const k = i / tr.length;
          ctx.strokeStyle = this.trailOn ? hexA(S.glow || '#9fd8ff', k * 0.5) : `rgba(220, 230, 255, ${k * 0.18 * Math.min(1, (sp - 1800) / 1500)})`;
          ctx.lineWidth = r * 2 * k * (this.trailOn ? 0.8 : 0.9);
          ctx.beginPath(); ctx.moveTo(tr[i - 1][0], tr[i - 1][1]); ctx.lineTo(tr[i][0], tr[i][1]); ctx.stroke();
        }
        ctx.restore();
      }
    }
    // shadow: offset grows with the height on a ramp
    ctx.fillStyle = `rgba(0, 0, 0, ${0.42 - Math.min(0.2, h / 400)})`;
    ctx.beginPath(); ctx.ellipse(x + 3 + h * 0.18, y + 5 + h * 0.3, r * 0.95, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    const S = SKINS[this.skin] || SKINS.chrome;
    if (S.glow && this.q.glow) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(this.glow(S.glow), x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4); ctx.globalCompositeOperation = 'source-over'; }
    const spr = this.ballSprite(this.skin);
    const rs = r * 1.4 * (spr.width - 2) / spr.width;
    ctx.drawImage(spr, x - rs, y - rs, rs * 2, rs * 2);
    // rolling marks
    const q = b.q;
    for (const p of SPECKS) {
      const v = qrot(q, p);
      if (v[2] < 0.15) continue;
      ctx.fillStyle = `rgba(40, 44, 56, ${0.32 * v[2]})`;
      ctx.beginPath(); ctx.arc(x + v[0] * r * 0.82, y + v[1] * r * 0.82, r * 0.12 * (0.5 + v[2] * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    void dt;
  }

  effects(ctx, dt, th) {
    // particles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.t += dt;
      if (p.t > p.life) { this.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 3; p.vy *= 1 - dt * 3;
      const k = 1 - p.t / p.life;
      ctx.strokeStyle = hexA(p.c, k); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); ctx.stroke();
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t > 0.3) { this.rings.splice(i, 1); continue; }
      ctx.strokeStyle = hexA(r.c, 0.7 * (1 - r.t / 0.3)); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, 6 + r.t * 120, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    // score popups
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.t += dt;
      const life = p.big ? 1.1 : 0.9;
      if (p.t > life) { this.pops.splice(i, 1); continue; }
      const k = p.t / life;
      ctx.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      const size = p.big ? 30 : 17;
      ctx.font = `900 ${size}px ${FONT}`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(p.text, p.x, p.y - k * 40);
      ctx.fillStyle = p.c; ctx.fillText(p.text, p.x, p.y - k * 40);
    }
    ctx.restore();
    // banner for the big moments
    if (this.banner) {
      const B = this.banner;
      B.t += dt;
      if (B.t > B.life) this.banner = null;
      else {
        const k = Math.min(1, B.t / 0.15), out = B.t > B.life - 0.3 ? (B.life - B.t) / 0.3 : 1;
        ctx.save();
        ctx.globalAlpha = Math.min(k, out);
        ctx.fillStyle = 'rgba(5, 3, 15, 0.72)';
        ctx.fillRect(30, 438, 446, B.sub ? 92 : 70);
        ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.strokeRect(30, 438, 446, B.sub ? 92 : 70);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const size = B.text.length > 14 ? 34 : 44;
        ctx.font = `900 ${size}px ${FONT}`;
        ctx.fillStyle = '#fff';
        ctx.shadowColor = th.accent; ctx.shadowBlur = 16;
        ctx.fillText(B.text, 253, 474);
        ctx.shadowBlur = 0;
        if (B.sub) { ctx.font = `700 16px ${FONT}`; ctx.fillStyle = hexA(th.text, 0.85); ctx.fillText(B.sub.slice(0, 48), 253, 510); }
        ctx.restore();
      }
    }
    if (this.flashA > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = hexA(this.flashC, this.flashA); ctx.fillRect(0, 0, 540, 1080);
      ctx.restore();
      this.flashA *= Math.exp(-dt * 7);
    }
  }
}

// rotate vector p by quaternion q = [x, y, z, w]
function qrot(q, p) {
  const [x, y, z, w] = q, [vx, vy, vz] = p;
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
