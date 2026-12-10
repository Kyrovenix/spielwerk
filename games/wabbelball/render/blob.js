// The figures ("Wabbel"): a jelly drop built from the two collision circles (upper r = 25 at −19,
// lower r = 33 at +13), so what you see is what the ball hits. Squash, stretch, lean and wobble are
// applied only to the drawing; the physics never sees them.
// The body with its material, light and gloss is drawn once per look and colour into a sprite;
// every frame only that sprite (deformed) and the eyes are drawn.
import { COLORS, byId } from '../data/content.js';

const UP_Y = -19, UP_R = 25, LO_Y = 13, LO_R = 33;
const TH = Math.asin((LO_R - UP_R) / (LO_Y - UP_Y)); // tangent angle between the circles
const BOTTOM = LO_Y + LO_R - 1.5; // where the figure rests on the sand

export function bodyPath(g) {
  g.beginPath();
  g.arc(0, UP_Y, UP_R, TH, Math.PI - TH, true);
  g.arc(0, LO_Y, LO_R, Math.PI - TH, TH, true);
  g.closePath();
}

function makeCanvas(w, h) {
  return typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
}
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixHex = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };

const SPRITE_W = 84, SPRITE_H = 104, OX = 42, OY = 52; // sprite box around the body (local units)
const cache = new Map();

// Body sprite: material, light, gloss and outline. `res` = pixels per unit.
export function bodySprite(skin, colorId, res) {
  const key = `${skin}|${colorId}|${res.toFixed(2)}`;
  let c = cache.get(key);
  if (c) return c;
  if (cache.size > 40) cache.clear();
  const col = byId(COLORS, colorId);
  c = makeCanvas(Math.ceil(SPRITE_W * res), Math.ceil(SPRITE_H * res));
  const g = c.getContext('2d');
  g.setTransform(res, 0, 0, res, OX * res, OY * res);
  bodyPath(g);
  g.save();
  g.clip();
  paintSkin(g, skin, col);
  shade(g, skin, col);
  g.restore();
  // outline
  bodyPath(g);
  g.lineWidth = skin === 'retro' ? 3 : 1.3;
  g.strokeStyle = skin === 'retro' ? '#14151b' : rgba(col.dark, 0.6);
  g.stroke();
  cache.set(key, c);
  return c;
}

function paintSkin(g, skin, col) {
  const r = rnd(skin.length * 131 + col.id.length * 7);
  const fillGrad = (stops, x0 = -12, y0 = -26, r0 = 4, r1 = 74) => {
    const gr = g.createRadialGradient(x0, y0, r0, 2, 8, r1);
    for (const [o, cc] of stops) gr.addColorStop(o, cc);
    g.fillStyle = gr; g.fillRect(-50, -60, 100, 120);
  };
  switch (skin) {
    case 'retro': {
      g.fillStyle = col.base; g.fillRect(-50, -60, 100, 120);
      g.fillStyle = col.light; g.fillRect(-50, -60, 100, 38);
      g.fillStyle = rgba(col.dark, 0.55);
      for (let y = 4; y < 50; y += 3) for (let x = -40 + ((y / 3) % 2) * 1.5; x < 40; x += 3) if (y > 10 + Math.abs(x) * 0.15) g.fillRect(x, y, 1.5, 1.5);
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(-18, -38, 6, 6); g.fillRect(-12, -42, 6, 4);
      return;
    }
    case 'ice': {
      fillGrad([[0, '#f4feff'], [0.35, mixHex('#9fe6ff', col.base, 0.35)], [1, mixHex('#2f7fb8', col.dark, 0.35)]]);
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 0.7;
      for (let i = 0; i < 5; i++) { let x = -20 + r() * 40, y = -30 + r() * 60; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 16; y += r() * 10; g.lineTo(x, y); } g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 40; i++) g.fillRect(-36 + r() * 72, -42 + r() * 88, 0.9, 0.9);
      return;
    }
    case 'lava': {
      g.fillStyle = '#231a18'; g.fillRect(-50, -60, 100, 120);
      fillGrad([[0, 'rgba(120,90,80,0.6)'], [0.5, 'rgba(60,40,36,0.3)'], [1, 'rgba(0,0,0,0.5)']]);
      g.lineCap = 'round';
      for (const [w, c] of [[4, rgba(col.base, 0.35)], [2.2, '#ff7a1a'], [0.9, '#ffe08a']]) {
        g.strokeStyle = c; g.lineWidth = w;
        const rr = rnd(77);
        for (let i = 0; i < 7; i++) { let x = -26 + rr() * 52, y = -36 + rr() * 76; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { x += (rr() - 0.5) * 22; y += (rr() - 0.3) * 16; g.lineTo(x, y); } g.stroke(); }
      }
      return;
    }
    case 'carbon': {
      g.fillStyle = '#1f2228'; g.fillRect(-50, -60, 100, 120);
      for (let y = -60; y < 60; y += 6) for (let x = -50; x < 50; x += 6) {
        const a = ((x + y) / 6) % 2 === 0;
        const gr = g.createLinearGradient(x, y, x + 6, y + 6);
        gr.addColorStop(0, a ? '#3a3f48' : '#2a2e35'); gr.addColorStop(1, a ? '#24272d' : '#40454f');
        g.fillStyle = gr; g.fillRect(x, y, 6, 6);
      }
      g.fillStyle = rgba(col.base, 0.32); g.fillRect(-50, -60, 100, 120);
      g.fillStyle = col.base; g.fillRect(-50, 6, 100, 4);
      return;
    }
    case 'chrome': {
      const gr = g.createLinearGradient(0, -46, 0, 46);
      gr.addColorStop(0, '#f6fbff'); gr.addColorStop(0.32, mixHex('#9cc3e6', col.base, 0.3)); gr.addColorStop(0.5, '#ffffff');
      gr.addColorStop(0.53, mixHex('#6a5a44', col.dark, 0.3)); gr.addColorStop(0.8, mixHex('#c9a874', col.base, 0.25)); gr.addColorStop(1, '#4a3d2e');
      g.fillStyle = gr; g.fillRect(-50, -60, 100, 120);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-22, -50, 6, 100);
      return;
    }
    case 'space': {
      fillGrad([[0, mixHex('#3b2a6b', col.base, 0.35)], [0.5, '#121436'], [1, '#05061a']]);
      const gr = g.createRadialGradient(8, 10, 2, 8, 10, 30);
      gr.addColorStop(0, rgba(col.light, 0.55)); gr.addColorStop(1, rgba(col.base, 0));
      g.fillStyle = gr; g.fillRect(-40, -30, 90, 80);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`; const s = r() < 0.15 ? 1.4 : 0.7; g.fillRect(-36 + r() * 72, -42 + r() * 86, s, s); }
      return;
    }
    case 'tropical': {
      fillGrad([[0, col.light], [0.45, col.base], [1, col.dark]]);
      for (let i = 0; i < 6; i++) {
        const x = -26 + r() * 52, y = -30 + r() * 70, s = 4 + r() * 3;
        g.fillStyle = 'rgba(30,140,70,0.75)';
        g.beginPath(); g.ellipse(x + s * 1.5, y + s, s * 1.7, s * 0.6, 0.6, 0, Math.PI * 2); g.fill();
        g.fillStyle = r() < 0.5 ? '#ff4f7b' : '#fff3a8';
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7, s * 0.6, s * 0.35, a, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(x, y, s * 0.3, 0, Math.PI * 2); g.fill();
      }
      return;
    }
    case 'gold': {
      fillGrad([[0, '#fff6c8'], [0.3, mixHex('#f1c44a', col.base, 0.15)], [0.7, '#c58f12'], [1, '#6e4a00']]);
      g.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 14; i++) { const x = -30 + r() * 60, y = -40 + r() * 80; g.fillRect(x, y, 1, 1); }
      return;
    }
    case 'robot': {
      const gr = g.createLinearGradient(-40, -40, 40, 40);
      gr.addColorStop(0, '#e6ebf1'); gr.addColorStop(0.5, '#a8b2bf'); gr.addColorStop(1, '#5d6673');
      g.fillStyle = gr; g.fillRect(-50, -60, 100, 120);
      g.strokeStyle = 'rgba(40,48,60,0.55)'; g.lineWidth = 1;
      for (const y of [-14, 8, 28]) { g.beginPath(); g.moveTo(-50, y); g.lineTo(50, y); g.stroke(); }
      g.beginPath(); g.moveTo(0, 8); g.lineTo(0, 28); g.stroke();
      g.fillStyle = 'rgba(30,36,46,0.6)';
      for (const [x, y] of [[-24, -10], [24, -10], [-28, 12], [28, 12], [-26, 32], [26, 32]]) { g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = rgba(col.base, 0.55); g.fillRect(-50, 18, 100, 6);
      return;
    }
    default:
      fillGrad([[0, col.light], [0.42, col.base], [1, col.dark]]);
  }
}

function shade(g, skin, col) {
  // jelly glow from inside, near the bottom
  if (skin === 'classic' || skin === 'tropical' || skin === 'ice') {
    const gr = g.createRadialGradient(6, 22, 2, 6, 22, 30);
    gr.addColorStop(0, rgba(col.light, skin === 'ice' ? 0.35 : 0.3)); gr.addColorStop(1, rgba(col.light, 0));
    g.fillStyle = gr; g.fillRect(-40, -10, 80, 60);
  }
  // contact shadow at the bottom
  const ao = g.createLinearGradient(0, 26, 0, 47);
  ao.addColorStop(0, 'rgba(0,0,0,0)'); ao.addColorStop(1, 'rgba(0,0,0,0.28)');
  g.fillStyle = ao; g.fillRect(-40, 26, 80, 22);
  // cool rim light on the shadow side
  g.strokeStyle = skin === 'lava' || skin === 'space' ? 'rgba(255,150,80,0.25)' : 'rgba(210,235,255,0.35)';
  g.lineWidth = 3;
  g.save(); g.translate(2.2, 1.5); bodyPath(g); g.restore();
  g.save(); g.globalCompositeOperation = 'source-atop'; g.translate(-1.5, -1); bodyPath(g); g.stroke(); g.restore();
  if (skin === 'retro') return;
  // gloss
  const gl = skin === 'carbon' || skin === 'chrome' || skin === 'gold' || skin === 'robot' ? 0.85 : 0.7;
  g.save(); g.translate(-11, -31); g.rotate(-0.55);
  const hg = g.createRadialGradient(0, 0, 0.5, 0, 0, 10);
  hg.addColorStop(0, `rgba(255,255,255,${gl})`); hg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hg; g.scale(1.4, 0.8); g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(-4.5, -37, 2.2, 0, Math.PI * 2); g.fill();
}

// ---------- animation state of one figure (visual only) ----------
export class BlobLook {
  constructor(side) {
    this.side = side;
    this.q = 0; this.qv = 0; // squash (−) / stretch (+) spring
    this.lean = 0;
    this.wob = 0; this.wobv = 0; // sideways jiggle
    this.blinkT = 2 + Math.random() * 3; this.blink = 0;
    this.mood = 'neutral'; this.moodT = 0;
    this.eyeX = 0; this.eyeY = 0; this.face = side ? -1 : 1;
    this.squint = 0;
    this.hop = 0; this.hopV = 0;
    this.t = Math.random() * 10;
  }
  setMood(m, sec = 1.8) { this.mood = m; this.moodT = sec; }
  kick(kind, power = 1) {
    if (kind === 'jump') this.qv += 3.2;
    else if (kind === 'land') this.qv -= Math.min(5, 1.5 + power * 0.35);
    else if (kind === 'hit') { this.qv -= 1.6 + power * 1.5; this.squint = 0.16; this.wobv += (Math.random() - 0.5) * 4; }
    else if (kind === 'cheer') { this.hopV = -0; this.qv += 2.2; }
  }
  // dt in seconds, b: interpolated physics state of the figure, ball: interpolated ball
  update(dt, b, ball, calm) {
    this.t += dt;
    const k = 170, c = 10;
    const airT = b.onGround ? 0 : Math.max(-0.1, Math.min(0.14, -b.vy * 0.011));
    const a = -k * (this.q - airT) - c * this.qv;
    this.qv += a * dt; this.q += this.qv * dt;
    this.q = Math.max(-0.32, Math.min(0.3, this.q));
    const wa = -150 * this.wob - 8 * this.wobv;
    this.wobv += wa * dt; this.wob += this.wobv * dt;
    const targetLean = calm ? 0 : -b.vx * 0.032;
    this.lean += (targetLean - this.lean) * Math.min(1, dt * 12);
    // eyes follow the ball
    const dx = ball.x - b.x, dy = ball.y - (b.y - 22), d = Math.hypot(dx, dy) || 1;
    const tx = (dx / d) * 3.4, ty = (dy / d) * 3.2;
    this.eyeX += (tx - this.eyeX) * Math.min(1, dt * 14);
    this.eyeY += (ty - this.eyeY) * Math.min(1, dt * 14);
    const faceT = Math.max(-1, Math.min(1, dx / 160));
    this.face += (faceT - this.face) * Math.min(1, dt * 6);
    // blinking
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 0.13; this.blinkT = 2.2 + Math.random() * 4; }
    if (this.blink > 0) this.blink -= dt;
    if (this.squint > 0) this.squint -= dt;
    if (this.moodT > 0) { this.moodT -= dt; if (this.moodT <= 0 && this.mood !== 'win' && this.mood !== 'lose') this.mood = 'neutral'; }
    // happy hops (visual, small)
    if ((this.mood === 'happy' || this.mood === 'win') && b.onGround && !calm) {
      this.hopV += 900 * dt; this.hop += this.hopV * dt;
      if (this.hop >= 0) { this.hop = 0; this.hopV = this.mood === 'win' ? -170 : this.moodT > 1 ? -120 : 0; }
    } else { this.hop = Math.min(0, this.hop + 200 * dt); this.hopV = 0; }
  }
}

// Draws a figure at x/y (physics centre) with its look state. `res` = pixels per unit for the sprite.
export function drawBlob(ctx, x, y, look, skin, colorId, res, opts = {}) {
  const col = byId(COLORS, colorId);
  const spr = bodySprite(skin, colorId, res);
  const breathe = opts.calm ? 0 : Math.sin(look.t * 2.2) * 0.012;
  const sy = 1 + look.q + breathe, sx = 1 - look.q * 0.55 - breathe * 0.6;
  ctx.save();
  ctx.translate(x, y + BOTTOM + look.hop * 0.5);
  ctx.transform(sx, 0, look.lean + look.wob * 0.05, sy, 0, 0);
  ctx.translate(0, -BOTTOM);
  if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
  ctx.drawImage(spr, -OX, -OY, SPRITE_W, SPRITE_H);
  // living materials
  if (skin === 'lava' && !opts.calm) {
    ctx.save(); bodyPath(ctx); ctx.clip();
    ctx.globalAlpha = 0.18 + 0.14 * Math.sin(look.t * 3.1);
    const gr = ctx.createRadialGradient(0, 20, 2, 0, 20, 40); gr.addColorStop(0, '#ff9a3a'); gr.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = gr; ctx.fillRect(-40, -40, 80, 90); ctx.restore();
  } else if (skin === 'space' && !opts.calm) {
    ctx.save(); bodyPath(ctx); ctx.clip();
    for (let i = 0; i < 6; i++) { const a = Math.sin(look.t * 2 + i * 2.3); if (a > 0.6) { ctx.fillStyle = `rgba(255,255,255,${(a - 0.6) * 2.4})`; ctx.fillRect(-22 + i * 9, -20 + ((i * 17) % 50), 1.6, 1.6); } }
    ctx.restore();
  }
  if (skin === 'robot') {
    ctx.strokeStyle = '#8f99a6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -43); ctx.lineTo(0, -54); ctx.stroke();
    ctx.fillStyle = col.base; ctx.beginPath(); ctx.arc(0, -56, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.4 * Math.sin(look.t * 4)})`; ctx.beginPath(); ctx.arc(-0.8, -57, 1.2, 0, Math.PI * 2); ctx.fill();
  }
  drawFace(ctx, look, skin, col);
  ctx.restore();
}

function drawFace(ctx, L, skin, col) {
  const fx = L.face * 5, ey = -22;
  const mood = L.mood;
  const closed = L.blink > 0 ? 1 : 0;
  const ink = skin === 'robot' ? col.base : '#1b1d26';
  for (const s of [-1, 1]) {
    const cx = s * 9 + fx, cy = ey;
    if (skin === 'robot') {
      ctx.fillStyle = '#1a2230'; ctx.fillRect(cx - 6.5, cy - 5, 13, 10);
      const h = closed || mood === 'happy' || mood === 'win' ? 2 : 7;
      ctx.fillStyle = col.light; ctx.shadowColor = col.base; ctx.shadowBlur = 6;
      ctx.fillRect(cx - 4.5 + L.eyeX * 0.6, cy - h / 2 + L.eyeY * 0.5, 9, h);
      ctx.shadowBlur = 0;
      continue;
    }
    if (mood === 'happy' || mood === 'win' || (mood === 'hello' && s === 1)) {
      ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy + 3, 6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      continue;
    }
    // white of the eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cx, cy, 7.2, 8.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 0.8; ctx.stroke();
    // pupil and glint
    const px = cx + L.eyeX, py = cy + L.eyeY + (mood === 'sad' || mood === 'lose' ? 2 : 0);
    ctx.fillStyle = skin === 'retro' ? '#14151b' : mixHex(col.dark, '#11131a', 0.6);
    if (skin === 'retro') ctx.fillRect(px - 3.6, py - 4, 7.2, 8);
    else { ctx.beginPath(); ctx.arc(px, py, 4.3, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px - 1.5, py - 1.8, 1.4, 0, Math.PI * 2); ctx.fill();
    // lids: blink, squint, focus, sadness
    let lid = closed ? 1 : L.squint > 0 ? 0.55 : mood === 'focus' ? 0.28 : mood === 'sad' || mood === 'lose' ? 0.38 : 0;
    if (lid > 0) {
      ctx.save();
      ctx.beginPath(); ctx.ellipse(cx, cy, 7.6, 9, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = skin === 'lava' ? '#2a1d1a' : skin === 'carbon' ? '#2a2e35' : skin === 'space' ? '#141634' : col.base;
      const tilt = mood === 'sad' || mood === 'lose' ? -s * 3 : mood === 'focus' ? s * 2.5 : 0;
      ctx.beginPath(); ctx.moveTo(cx - 9, cy - 10); ctx.lineTo(cx + 9, cy - 10);
      ctx.lineTo(cx + 9, cy - 9 + 18 * lid + tilt); ctx.lineTo(cx - 9, cy - 9 + 18 * lid - tilt); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - 9, cy - 9 + 18 * lid - tilt); ctx.lineTo(cx + 9, cy - 9 + 18 * lid + tilt); ctx.stroke();
      ctx.restore();
    }
  }
  // mouth only for strong feelings
  ctx.strokeStyle = skin === 'robot' ? col.base : 'rgba(20,20,30,0.75)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  const mx = fx * 0.8, my = -7;
  if (mood === 'happy' || mood === 'win' || mood === 'hello') { ctx.beginPath(); ctx.arc(mx, my - 3, 5.5, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke(); }
  else if (mood === 'sad' || mood === 'lose') { ctx.beginPath(); ctx.arc(mx, my + 4, 4.5, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); }
  else if (L.squint > 0.05) { ctx.beginPath(); ctx.ellipse(mx, my, 2, 2.4, 0, 0, Math.PI * 2); ctx.stroke(); }
  if (mood === 'lose' && skin !== 'robot') {
    ctx.fillStyle = 'rgba(170,220,255,0.85)'; ctx.beginPath(); ctx.moveTo(22, -34); ctx.quadraticCurveTo(26, -27, 22, -25); ctx.quadraticCurveTo(18, -27, 22, -34); ctx.fill();
  }
}

// A small preview for menus (canvas element of the page).
export function drawBlobPreview(canvas, skin, colorId, mood = 'neutral', t = 0) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, s = Math.min(W / 110, H / 120);
  g.clearRect(0, 0, W, H);
  const look = new BlobLook(0);
  look.mood = mood; look.t = t; look.eyeX = 1.5; look.eyeY = -1; look.face = 0.3; look.blinkT = 9;
  g.save(); g.translate(W / 2, H / 2 + 6 * s); g.scale(s, s);
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(0, 46, 34, 6, 0, 0, Math.PI * 2); g.fill();
  drawBlob(g, 0, 0, look, skin, colorId, s * 1.5, { calm: true });
  g.restore();
}
