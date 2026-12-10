'use strict';
// =====================================================================
//  Prozedurale Texturen (Canvas)
// =====================================================================
const Tex = {
  cache: {},
  canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
  tex(c, o) {
    o = o || {};
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
    t.needsUpdate = true;
    return t;
  },
  get(key, w, h, draw, o) {
    if (this.cache[key]) return this.cache[key];
    const c = this.canvas(w, h);
    draw(c.getContext('2d'), w, h, c);
    return (this.cache[key] = this.tex(c, o));
  },
  speckle(g, w, h, n, a0, a1, light, size) {
    size = size || 1;
    for (let i = 0; i < n; i++) {
      const v = light ? 255 : 0;
      g.fillStyle = `rgba(${v},${v},${v},${U.rand(a0, a1).toFixed(3)})`;
      g.fillRect(Math.random() * w, Math.random() * h, size, size);
    }
  },
  blotch(g, w, h, n, r0, r1, rgb, a0, a1) {
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = U.rand(r0, r1);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb},${U.rand(a0, a1).toFixed(3)})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  },

  concrete() {
    return this.get('concrete', 1024, 1024, (g, w, h) => {
      g.fillStyle = '#86847f'; g.fillRect(0, 0, w, h);
      this.blotch(g, w, h, 60, 40, 180, '60,58,54', 0.05, 0.16);
      this.blotch(g, w, h, 40, 30, 140, '200,196,188', 0.04, 0.12);
      this.speckle(g, w, h, 26000, 0.04, 0.16, false, 1);
      this.speckle(g, w, h, 16000, 0.03, 0.12, true, 1);
      this.speckle(g, w, h, 1500, 0.05, 0.2, false, 2);
      // Fugen (Dehnungsfugen) alle 512 px
      g.strokeStyle = 'rgba(40,38,35,0.35)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, 1); g.lineTo(w, 1); g.moveTo(1, 0); g.lineTo(1, h); g.stroke();
      // Haarrisse
      g.strokeStyle = 'rgba(45,43,40,0.25)'; g.lineWidth = 1;
      for (let k = 0; k < 7; k++) {
        let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 40; s++) { x += U.rand(-6, 6); y += U.rand(-6, 6); g.lineTo(x, y); }
        g.stroke();
      }
    }, { repeat: [4, 3] });
  },
  concreteBump() {
    return this.get('concreteBump', 512, 512, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      this.speckle(g, w, h, 30000, 0.05, 0.3, false, 1);
      this.speckle(g, w, h, 20000, 0.05, 0.25, true, 1);
    }, { linear: true, repeat: [8, 6] });
  },
  plaster(tint) {
    tint = tint || '#d6d0c4';
    return this.get('plaster' + tint, 512, 512, (g, w, h) => {
      g.fillStyle = tint; g.fillRect(0, 0, w, h);
      this.blotch(g, w, h, 30, 40, 160, '120,110,95', 0.02, 0.06);
      this.speckle(g, w, h, 14000, 0.02, 0.07, false, 1);
      this.speckle(g, w, h, 9000, 0.02, 0.08, true, 1);
    }, { repeat: [3, 1.5] });
  },
  wood(key, base) {
    base = base || [156, 108, 64];
    return this.get('wood' + (key || ''), 1024, 256, (g, w, h) => {
      g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        const k = Math.sin(y * 0.09 + Math.sin(y * 0.013) * 4) * 0.5 + 0.5;
        g.fillStyle = `rgba(70,40,15,${(0.05 + k * 0.12).toFixed(3)})`;
        g.fillRect(0, y, w, 1);
      }
      for (let i = 0; i < 180; i++) {
        const y = Math.random() * h, x = Math.random() * w, l = U.rand(40, 260);
        g.strokeStyle = `rgba(60,32,10,${U.rand(0.05, 0.18).toFixed(3)})`; g.lineWidth = U.rand(0.5, 1.6);
        g.beginPath(); g.moveTo(x, y);
        g.bezierCurveTo(x + l * 0.3, y + U.rand(-4, 4), x + l * 0.6, y + U.rand(-4, 4), x + l, y + U.rand(-3, 3)); g.stroke();
      }
      g.fillStyle = 'rgba(50,28,10,0.5)';
      for (let p = 1; p < 4; p++) g.fillRect(0, p * h / 4, w, 1.5);
      this.speckle(g, w, h, 5000, 0.02, 0.08, true, 1);
    }, { repeat: [1, 1] });
  },
  pegboard() {
    return this.get('pegboard', 512, 256, (g, w, h) => {
      g.fillStyle = '#b48a5b'; g.fillRect(0, 0, w, h);
      this.speckle(g, w, h, 8000, 0.03, 0.1, false, 1);
      for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) {
        g.fillStyle = '#2b2118'; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,240,210,0.25)'; g.beginPath(); g.arc(x + 0.8, y + 0.8, 2.6, 0, Math.PI * 2); g.fill();
      }
    }, { repeat: [4, 2] });
  },
  pcb(kind, seed) {
    kind = kind || 'black';
    return this.get('pcb' + kind + (seed || 0), 512, 640, (g, w, h) => {
      const rnd = U.seeded(seed || 7);
      const base = kind === 'green' ? '#1d4a2f' : kind === 'blue' ? '#163052' : '#15171a';
      const trace = kind === 'green' ? 'rgba(90,170,110,0.35)' : kind === 'blue' ? 'rgba(90,140,200,0.3)' : 'rgba(120,130,140,0.18)';
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      g.strokeStyle = trace; g.lineWidth = 1.2;
      for (let i = 0; i < 260; i++) {
        let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 4; s++) {
          if (rnd() < 0.5) x += (rnd() - 0.5) * 120; else y += (rnd() - 0.5) * 120;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.fillStyle = 'rgba(200,170,90,0.6)';
      for (let i = 0; i < 500; i++) { const x = rnd() * w, y = rnd() * h; g.fillRect(x, y, 2, 2); }
      g.fillStyle = 'rgba(230,230,230,0.55)'; g.font = '9px monospace';
      const labels = ['R12', 'C204', 'Q3', 'L7', 'U12', 'C88', 'R301', 'JP1', 'D4', 'VR1', 'C17', 'R5'];
      for (let i = 0; i < 40; i++) g.fillText(labels[Math.floor(rnd() * labels.length)], rnd() * w, rnd() * h);
    }, { clamp: true });
  },
  cardboard(label, sub) {
    const key = 'box:' + (label || '') + '|' + (sub || '');
    return this.get(key, 512, 512, (g, w, h) => {
      g.fillStyle = '#b08455'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(80,50,20,0.06)'; g.fillRect(x, 0, 2, h); }
      this.speckle(g, w, h, 7000, 0.03, 0.12, false, 1);
      this.blotch(g, w, h, 6, 30, 80, '90,60,30', 0.05, 0.12);
      g.fillStyle = 'rgba(214,190,130,0.75)'; g.fillRect(w * 0.42, 0, w * 0.16, h);
      if (label) {
        g.fillStyle = '#f4f2ec'; g.fillRect(40, 60, 300, 170);
        g.strokeStyle = '#333'; g.lineWidth = 2; g.strokeRect(40, 60, 300, 170);
        g.fillStyle = '#111'; g.font = 'bold 26px Inter, Arial, sans-serif'; g.fillText(label.slice(0, 20), 56, 104);
        g.font = '20px Inter, Arial, sans-serif'; g.fillStyle = '#333'; g.fillText((sub || '').slice(0, 26), 56, 136);
        for (let i = 0; i < 34; i++) { g.fillStyle = '#111'; const bw = 1 + Math.floor(Math.random() * 4); g.fillRect(56 + i * 7.5, 160, bw, 50); }
      }
      g.save(); g.translate(w - 120, h - 90); g.strokeStyle = 'rgba(40,30,20,0.6)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(0, 40); g.lineTo(20, 0); g.lineTo(40, 40); g.moveTo(50, 40); g.lineTo(70, 0); g.lineTo(90, 40); g.stroke(); g.restore();
    }, { clamp: true });
  },
  asphalt() {
    return this.get('asphalt', 512, 512, (g, w, h) => {
      g.fillStyle = '#3f4144'; g.fillRect(0, 0, w, h);
      this.speckle(g, w, h, 30000, 0.05, 0.25, false, 1);
      this.speckle(g, w, h, 18000, 0.04, 0.2, true, 1);
      this.blotch(g, w, h, 14, 30, 90, '20,20,20', 0.08, 0.18);
    }, { repeat: [5, 4] });
  },
  grass() {
    return this.get('grass', 512, 512, (g, w, h) => {
      g.fillStyle = '#4f6e33'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40000; i++) {
        const v = U.rand(-30, 30);
        g.fillStyle = `rgba(${80 + v},${120 + v},${50 + v * 0.5},0.5)`;
        g.fillRect(Math.random() * w, Math.random() * h, 1, U.rand(1, 4));
      }
    }, { repeat: [10, 10] });
  },
  brick() {
    return this.get('brick', 512, 512, (g, w, h) => {
      g.fillStyle = '#c9c2b5'; g.fillRect(0, 0, w, h);
      const bh = 32, bw = 96;
      for (let r = 0; r < h / bh; r++) {
        for (let c = -1; c < w / bw + 1; c++) {
          const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
          const v = U.rand(-12, 12);
          g.fillStyle = `rgb(${200 + v},${194 + v},${182 + v})`;
          g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        }
      }
      this.speckle(g, w, h, 9000, 0.02, 0.08, false, 1);
    }, { repeat: [4, 2] });
  },
  meshFront(color) {
    return this.get('mesh' + color, 256, 256, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.75)';
      const s = 10;
      for (let y = 0; y < h; y += s * 0.87) for (let x = 0; x < w; x += s) {
        const ox = (Math.round(y / (s * 0.87)) % 2) ? s / 2 : 0;
        g.beginPath();
        for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(x + ox + Math.cos(a) * 3.8, y + Math.sin(a) * 3.8); }
        g.fill();
      }
    }, { repeat: [2, 4] });
  },
  label(key, w, h, draw) { return this.get('lbl:' + key, w, h, draw, { clamp: true }); },
  textLabel(text, o) {
    o = o || {};
    const key = 'tl:' + text + JSON.stringify(o);
    return this.get(key, o.w || 512, o.h || 128, (g, w, h) => {
      if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); } else g.clearRect(0, 0, w, h);
      g.fillStyle = o.fg || '#fff';
      g.font = (o.weight || '700') + ' ' + (o.size || 56) + 'px ' + (o.font || 'Chakra Petch, Inter, Arial, sans-serif');
      g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
      const lines = String(text).split('\n');
      const lh = (o.size || 56) * 1.15;
      lines.forEach((ln, i) => g.fillText(ln, o.align === 'left' ? 16 : w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh));
    }, { clamp: true });
  },
  poster(key, draw) { return this.get('poster:' + key, 512, 720, draw, { clamp: true }); },
  dust() {
    return this.get('dust', 256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = `rgba(150,140,122,${U.rand(0.2, 0.9).toFixed(2)})`;
        const s = U.rand(1, 3.5);
        g.fillRect(Math.random() * w, Math.random() * h, s, s);
      }
      this.blotch(g, w, h, 30, 10, 40, '160,150,130', 0.3, 0.7);
    }, {});
  },
};
