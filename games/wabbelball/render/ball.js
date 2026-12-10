// The ball: a stylised volleyball with three swirled panel groups. The panels are drawn once per
// design into a sprite and rotated every frame; light, shade and a thin outline stay fixed so the
// ball reads well in front of sky, sea and sand. Every design has the same radius and physics.
import { BALLS, byId } from '../data/content.js';
import { BALL_R } from '../core/constants.js';

const cache = new Map();
function makeCanvas(w, h) {
  return typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
}

const seam = (g, a, R) => {
  // one swirled seam from near the centre to the rim
  g.moveTo(Math.cos(a) * R * 0.08, Math.sin(a) * R * 0.08);
  g.quadraticCurveTo(Math.cos(a + 0.95) * R * 0.62, Math.sin(a + 0.95) * R * 0.62, Math.cos(a + 0.35) * R * 1.02, Math.sin(a + 0.35) * R * 1.02);
};

function panels(design, res) {
  const key = `p|${design.id}|${res.toFixed(2)}`;
  let c = cache.get(key);
  if (c) return c;
  const R = BALL_R, S = Math.ceil(R * 2 * res + 4);
  c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.setTransform(res, 0, 0, res, S / 2, S / 2);
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = design.panels[2]; g.fillRect(-R, -R, R * 2, R * 2);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3, b = a + (Math.PI * 2) / 3;
    g.beginPath();
    seam(g, a, R);
    g.arc(0, 0, R * 1.02, a + 0.35, b + 0.35);
    g.lineTo(Math.cos(b + 0.35) * R * 1.02, Math.sin(b + 0.35) * R * 1.02);
    g.quadraticCurveTo(Math.cos(b + 0.95) * R * 0.62, Math.sin(b + 0.95) * R * 0.62, Math.cos(b) * R * 0.08, Math.sin(b) * R * 0.08);
    g.closePath();
    g.fillStyle = design.panels[i % 2];
    g.fill();
  }
  // finishes
  if (design.finish === 'carbon') {
    for (let y = -R; y < R; y += 4) for (let x = -R; x < R; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)'; g.fillRect(x, y, 4, 4); }
  } else if (design.finish === 'print') {
    g.fillStyle = 'rgba(30,140,90,0.55)';
    for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 8 + (i % 3) * 7; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, 5, 2, a, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(255,80,120,0.8)';
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; g.beginPath(); g.arc(Math.cos(a) * 18, Math.sin(a) * 18, 2.4, 0, Math.PI * 2); g.fill(); }
  } else if (design.finish === 'leather') {
    g.fillStyle = 'rgba(80,40,10,0.12)';
    for (let i = 0; i < 80; i++) g.fillRect(-R + ((i * 37) % 63), -R + ((i * 53) % 63), 1, 1);
  }
  // seams: three swirls, each with two thin parallel lines for the panel strips
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    g.strokeStyle = design.seam; g.lineWidth = 1.6;
    g.beginPath(); seam(g, a, R); g.stroke();
    g.lineWidth = 0.8; g.globalAlpha = 0.6;
    g.beginPath(); seam(g, a + 0.7, R); seam(g, a + 1.4, R); g.stroke();
    g.globalAlpha = 1;
    if (design.finish === 'leather') { g.setLineDash([1.5, 2]); g.strokeStyle = '#f0d9b0'; g.lineWidth = 0.7; g.beginPath(); seam(g, a + 0.08, R); g.stroke(); g.setLineDash([]); }
  }
  g.fillStyle = design.seam; g.beginPath(); g.arc(0, 0, 2.2, 0, Math.PI * 2); g.fill();
  cache.set(key, c);
  return c;
}

function shading(design, res, dark) {
  const key = `s|${design.finish}|${res.toFixed(2)}|${dark ? 1 : 0}`;
  let c = cache.get(key);
  if (c) return c;
  const R = BALL_R, S = Math.ceil(R * 2 * res + 8);
  c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.setTransform(res, 0, 0, res, S / 2, S / 2);
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2);
  const metal = design.finish === 'metal' || design.finish === 'carbon';
  const sh = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.05);
  sh.addColorStop(0, `rgba(255,255,255,${metal ? 0.5 : 0.32})`);
  sh.addColorStop(0.45, 'rgba(255,255,255,0)');
  sh.addColorStop(0.8, 'rgba(0,0,0,0.12)');
  sh.addColorStop(1, `rgba(0,0,0,${metal ? 0.5 : 0.38})`);
  g.fillStyle = sh; g.fill();
  // gloss spot
  g.fillStyle = `rgba(255,255,255,${metal ? 0.85 : 0.6})`;
  g.beginPath(); g.ellipse(-R * 0.38, -R * 0.45, R * 0.2, R * 0.12, -0.6, 0, Math.PI * 2); g.fill();
  // outline for contrast on any background
  g.beginPath(); g.arc(0, 0, R - 0.4, 0, Math.PI * 2);
  g.strokeStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(20,24,34,0.55)'; g.lineWidth = 1.4; g.stroke();
  cache.set(key, c);
  return c;
}

export function drawBall(ctx, x, y, rot, designId, res, opts = {}) {
  const d = byId(BALLS, designId), R = BALL_R;
  const p = panels(d, res), s = shading(d, res, opts.dark);
  ctx.save();
  ctx.translate(x, y);
  if (opts.squash) {
    const { nx, ny, k } = opts.squash;
    const a = Math.atan2(ny, nx);
    ctx.rotate(a); ctx.scale(1 - k, 1 + k * 0.6); ctx.rotate(-a);
  }
  if (d.finish === 'glow') {
    ctx.shadowColor = d.panels[0]; ctx.shadowBlur = 14;
    ctx.fillStyle = d.panels[0]; ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.save(); ctx.rotate(rot);
  const ps = (R * 2 * res + 4) / res;
  ctx.drawImage(p, -ps / 2, -ps / 2, ps, ps);
  ctx.restore();
  const ss = (R * 2 * res + 8) / res;
  ctx.drawImage(s, -ss / 2, -ss / 2, ss, ss);
  ctx.restore();
}

export function drawBallPreview(canvas, designId, rot = 0.4) {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, k = Math.min(W, H) / (BALL_R * 2.6);
  g.clearRect(0, 0, W, H);
  g.save(); g.translate(W / 2, H / 2); g.scale(k, k);
  drawBall(g, 0, 0, rot, designId, k * 1.2);
  g.restore();
}
