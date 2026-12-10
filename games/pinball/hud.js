// Dot-matrix display (128 x 32 dots) like on a real machine: score, messages, the bonus
// count, game over and the attract cycle. Text is rendered small into an offscreen canvas
// and then drawn as glowing dots.
import { fmt } from './game.js';

export class Dmd {
  constructor(canvas, color = '#ff8a1f') {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.src = document.createElement('canvas'); this.src.width = 128; this.src.height = 32;
    this.sctx = this.src.getContext('2d', { willReadFrequently: true });
    this.color = color; this.msgs = []; this.t = 0; this.key = ''; this.acc = 0;
  }
  setColor(c) { this.color = c; this.key = ''; }
  push(m) {
    // a new message replaces older ones of the same text; at most three waiting
    this.msgs = this.msgs.filter((x) => x.text !== m.text);
    this.msgs.push({ ...m, age: 0 });
    if (this.msgs.length > 3) this.msgs.shift();
  }
  clear() { this.msgs = []; }

  // state: { mode: 'play'|'bonus'|'attract'|'over', score, ball, balls, mult, info, attract: [lines] }
  update(dt, st) {
    this.t += dt;
    this.acc += dt;
    if (this.msgs.length) { const m = this.msgs[0]; m.age += dt; if (m.age > m.t) this.msgs.shift(); }
    if (this.acc < 1 / 24) return;
    this.acc = 0;
    const c = this.sctx;
    c.fillStyle = '#000'; c.fillRect(0, 0, 128, 32);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const big = (s, y = 13, size = 16) => { c.font = `900 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`; c.fillText(s, 64, y, 124); };
    const small = (s, y = 27) => { c.font = `700 8px 'Archivo', 'Segoe UI', sans-serif`; c.fillText(s, 64, y, 124); };
    const m = this.msgs[0];
    if (m && st.mode !== 'attract') {
      const blink = m.big && m.age < 0.6 && Math.floor(m.age * 10) % 2;
      if (!blink) { big(m.text, m.sub ? 12 : 16, m.text.length > 13 ? 13 : 17); if (m.sub) small(m.sub, 27); }
    } else if (st.mode === 'bonus' && st.info) {
      const B = st.info;
      big(B.tilted ? 'TILT' : `BONUS ${fmt(B.base)}`, 11, 13);
      small(B.tilted ? 'kein Bonus' : `× ${B.x} = ${fmt(B.shown)}`, 26);
    } else if (st.mode === 'attract') {
      const lines = st.attract || ['PINBALL ARCADE'];
      const i = Math.floor(this.t / 2.6) % lines.length;
      const L = lines[i];
      big(L[0], L[1] ? 12 : 16, L[0].length > 12 ? 13 : 16);
      if (L[1]) small(L[1], 27);
    } else if (st.mode === 'over') {
      big('GAME OVER', 11, 14); small(fmt(st.score), 26);
    } else {
      big(fmt(st.score), 12, st.score >= 1e7 ? 15 : 18);
      small(`KUGEL ${st.ball}/${st.balls}   ${st.mult}×${st.info ? '   ' + st.info : ''}`, 27);
    }
    this.paint();
  }

  paint() {
    const cv = this.cv, ctx = this.ctx;
    const w = cv.clientWidth || 256, h = cv.clientHeight || 64, d = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(w * d) / 128, ch = Math.round(h * d) / 32, r = Math.min(cw, ch) * 0.42;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d) || this.bgKey !== this.color + cv.width) {
      cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      // the unlit dot grid, drawn once per size
      const bg = (this.bg = document.createElement('canvas'));
      bg.width = cv.width; bg.height = cv.height;
      const b = bg.getContext('2d');
      b.fillStyle = '#0a0503'; b.fillRect(0, 0, bg.width, bg.height);
      b.fillStyle = hexDim(this.color);
      for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) b.fillRect(x * cw + cw / 2 - r * 0.6, y * ch + ch / 2 - r * 0.6, r * 1.2, r * 1.2);
      this.bgKey = this.color + cv.width;
    }
    const px = this.sctx.getImageData(0, 0, 128, 32).data;
    ctx.drawImage(this.bg, 0, 0);
    ctx.fillStyle = hexDim(this.color, 0.28);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) if (px[(y * 128 + x) * 4] > 110) ctx.fillRect(x * cw + cw / 2 - r * 1.3, y * ch + ch / 2 - r * 1.3, r * 2.6, r * 2.6);
    ctx.fillStyle = this.color;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) if (px[(y * 128 + x) * 4] > 110) ctx.fillRect(x * cw + cw / 2 - r * 0.8, y * ch + ch / 2 - r * 0.8, r * 1.6, r * 1.6);
  }
}
function hexDim(hex, a = 0.08) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
