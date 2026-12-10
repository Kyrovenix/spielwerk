// The beaches. Everything is drawn here with the canvas, nothing is loaded.
// Depth: a camera at the height of the net top looks along the beach. A point at depth d (1 = the
// plane in which figures and ball move, smaller = closer, larger = further away) is projected
// towards the vanishing point (VPX, HZ). Figures, ball and the physics live in d = 1, so the play
// plane is drawn exactly as the physics sees it. Court, posts, catch nets, palms and the sea get
// their depth from the projection, which gives the 2.5D look without changing the game.
import { GROUND_Y, FIELD_W } from '../core/constants.js';

export const HZ = 296; // horizon (screen y of the sea line in the play plane units)
export const VPX = 400;
export const COURT_NEAR = 0.9, COURT_FAR = 1.12; // depth of the court edges

export function P(x, h, d) {
  const k = 1 / d;
  return [VPX + (x - VPX) * k, HZ + (GROUND_Y - h - HZ) * k];
}
const groundY = (d) => HZ + (GROUND_Y - HZ) / d;

// ---------- looks of the six beaches ----------
export const LOOKS = {
  classic: {
    sky: [[0, '#2e7fd8'], [0.55, '#7fbcf0'], [1, '#d9efff']], sun: { x: 150, y: 70, r: 30, core: '#fffef2', glow: 'rgba(255,246,205,0.55)', glowR: 170 },
    clouds: { n: 6, top: '#ffffff', bottom: '#cfe0f2', alpha: 0.95, speed: 3 }, haze: 'rgba(230,244,255,0.75)',
    sea: [[0, '#8fd0ea'], [0.3, '#2aa0d2'], [1, '#0f78b4']], glitter: 'rgba(255,255,255,0.8)', foam: 'rgba(255,255,255,0.92)', wet: '#c9ab78',
    sand: [[0, '#f5e2b5'], [1, '#e3c48a']], court: '#f9e9c4', courtEdge: 'rgba(160,120,60,0.18)', tape: '#2a6fdb', tapeLight: '#5f97ff',
    palm: { leaf: '#2e9a49', leaf2: '#4fbf62', dark: '#1b6a31', trunk: '#8b6a44', trunk2: '#6d5133' }, island: ['#5d9a7f', '#7fb79b'], rock: '#7c8a8e',
    light: -0.35, ambient: null, shadow: 'rgba(92,64,24,0.34)', birds: 2, props: ['tower', 'umbrellaL', 'umbrellaR', 'cooler'], wind: 1,
  },
  tropical: {
    sky: [[0, '#1f8fd6'], [0.6, '#6cc6f0'], [1, '#c9f3ff']], sun: { x: 650, y: 60, r: 32, core: '#fffef0', glow: 'rgba(255,250,210,0.6)', glowR: 190 },
    clouds: { n: 4, top: '#ffffff', bottom: '#d3eef7', alpha: 0.92, speed: 2.4 }, haze: 'rgba(215,248,255,0.7)',
    sea: [[0, '#7fe3ec'], [0.35, '#26c3c9'], [0.75, '#11a3b9'], [1, '#0b86a6']], glitter: 'rgba(255,255,255,0.85)', foam: 'rgba(255,255,255,0.95)', wet: '#d4b989',
    sand: [[0, '#fff1cf'], [1, '#efd7a0']], court: '#fff5da', courtEdge: 'rgba(170,130,70,0.16)', tape: '#ff6f3c', tapeLight: '#ffa07a',
    palm: { leaf: '#24a54a', leaf2: '#5fd068', dark: '#14702e', trunk: '#9a7650', trunk2: '#755636' }, island: ['#3f7a5a', '#63a079'], rock: '#5d5752', volcano: true,
    light: 0.3, ambient: null, shadow: 'rgba(90,70,30,0.3)', birds: 1, props: ['hut', 'umbrellaR', 'flowers', 'surf'], wind: 1.1, morePalms: true,
  },
  sunset: {
    sky: [[0, '#2b2a6b'], [0.35, '#7b3f84'], [0.7, '#f0785a'], [1, '#ffc46b']], sun: { x: 610, y: 262, r: 40, core: '#fff3c4', glow: 'rgba(255,170,90,0.6)', glowR: 260 },
    clouds: { n: 5, top: '#ffb48a', bottom: '#8c4f7d', alpha: 0.9, speed: 2 }, haze: 'rgba(255,190,140,0.55)',
    sea: [[0, '#f29a6e'], [0.25, '#9a5a7e'], [1, '#3a3a6e']], glitter: 'rgba(255,214,150,0.95)', foam: 'rgba(255,226,200,0.85)', wet: '#a87a5e',
    sand: [[0, '#e9b98d'], [1, '#c48a66']], court: '#f1c79e', courtEdge: 'rgba(110,60,40,0.22)', tape: '#3b3f8f', tapeLight: '#6a6fd0',
    palm: { leaf: '#3a2340', leaf2: '#4f2f52', dark: '#241529', trunk: '#3d2534', trunk2: '#2a1824' }, island: ['#6b3f63', '#8a5576'], rock: '#5a3a52',
    light: 0.75, ambient: 'rgba(255,150,90,0.18)', shadow: 'rgba(70,30,40,0.4)', birds: 2, props: ['tower', 'umbrellaR', 'fire'], wind: 0.8, silhouette: true,
  },
  morning: {
    sky: [[0, '#7aa6d6'], [0.5, '#e7c3c9'], [1, '#ffe6c9']], sun: { x: 120, y: 236, r: 28, core: '#fff6e0', glow: 'rgba(255,214,180,0.55)', glowR: 200 },
    clouds: { n: 5, top: '#fff3ec', bottom: '#d8b9c6', alpha: 0.85, speed: 1.6 }, haze: 'rgba(255,240,235,0.85)',
    sea: [[0, '#e5d5d8'], [0.3, '#9cbfd2'], [1, '#5d8fb2']], glitter: 'rgba(255,240,220,0.9)', foam: 'rgba(255,255,255,0.85)', wet: '#c3ab8c',
    sand: [[0, '#efdcc0'], [1, '#d7bd99']], court: '#f4e5cd', courtEdge: 'rgba(140,110,80,0.18)', tape: '#e2526b', tapeLight: '#ff8a9e',
    palm: { leaf: '#5f8f6a', leaf2: '#7aa983', dark: '#3f6a4c', trunk: '#8a7360', trunk2: '#6b5848' }, island: ['#9fb3c4', '#b9c8d4'], rock: '#8e97a3',
    light: -0.7, ambient: 'rgba(255,200,190,0.12)', shadow: 'rgba(90,70,70,0.28)', birds: 4, props: ['tower', 'boat', 'umbrellaClosed'], wind: 0.6, mist: true,
  },
  cloudy: {
    sky: [[0, '#5b6b7d'], [0.55, '#8d9cab'], [1, '#c3ccd5']], sun: null,
    clouds: { n: 9, top: '#e9eef2', bottom: '#7d8a99', alpha: 0.96, speed: 7 }, haze: 'rgba(205,214,222,0.8)',
    sea: [[0, '#9aabb6'], [0.3, '#557286'], [1, '#2f4e63']], glitter: 'rgba(230,240,245,0.35)', foam: 'rgba(240,246,250,0.95)', wet: '#a99a82',
    sand: [[0, '#ddd2b9'], [1, '#bfb193']], court: '#e6dcc4', courtEdge: 'rgba(90,80,60,0.2)', tape: '#f2a33a', tapeLight: '#ffc56f',
    palm: { leaf: '#3f7a52', leaf2: '#5a9168', dark: '#2a5a3a', trunk: '#7d6a55', trunk2: '#5f5040' }, island: ['#6d7d88', '#8795a0'], rock: '#6f777f',
    light: -0.2, ambient: 'rgba(150,170,190,0.12)', shadow: 'rgba(50,55,60,0.22)', birds: 0, props: ['tower', 'flag', 'umbrellaClosed'], wind: 2.4, whitecaps: true,
  },
  night: {
    sky: [[0, '#050b1e'], [0.6, '#0e1f45'], [1, '#22406e']], sun: null, moon: { x: 630, y: 80, r: 20 },
    clouds: { n: 3, top: '#3a4d72', bottom: '#162644', alpha: 0.7, speed: 1.4 }, haze: 'rgba(40,70,120,0.55)', stars: true,
    sea: [[0, '#1d3a66'], [0.3, '#102a52'], [1, '#081a38']], glitter: 'rgba(220,235,255,0.75)', foam: 'rgba(200,220,255,0.7)', wet: '#5b5d6a',
    sand: [[0, '#8f8a86'], [1, '#6f6a6a']], court: '#d9cfb8', courtEdge: 'rgba(30,30,40,0.25)', tape: '#20d2c4', tapeLight: '#7ff5ea',
    palm: { leaf: '#13233a', leaf2: '#1a2e48', dark: '#0b1626', trunk: '#1d2638', trunk2: '#141b2a' }, island: ['#132845', '#1b3456'], rock: '#1c2840',
    light: 0, ambient: 'rgba(120,150,255,0.10)', shadow: 'rgba(10,10,25,0.5)', birds: 0, props: ['floodlights', 'umbrellaClosed'], wind: 0.5, lit: true, silhouette: true,
  },
};

// small deterministic noise so every beach looks the same each time
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const grad = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of stops) g.addColorStop(o, c); return g; };

function makeCanvas(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(Math.max(1, w), Math.max(1, h)) : Object.assign(document.createElement('canvas'), { width: Math.max(1, w), height: Math.max(1, h) });
  return c;
}

// A soft cumulus cloud drawn once into its own canvas.
function cloudSprite(look, w, h, seed, res) {
  const c = makeCanvas(Math.ceil(w * res), Math.ceil(h * res)), g = c.getContext('2d'), r = rnd(seed);
  g.scale(res, res);
  const blobs = [];
  const n = 7 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const bx = w * (0.15 + 0.7 * t) + (r() - 0.5) * w * 0.08;
    const br = h * (0.22 + 0.28 * Math.sin(Math.PI * t)) * (0.8 + r() * 0.4);
    blobs.push([bx, h * 0.62 - br * 0.55, br]);
  }
  g.fillStyle = grad(g, 0, 0, 0, h, [[0, look.clouds.top], [0.55, look.clouds.top], [1, look.clouds.bottom]]);
  g.beginPath();
  for (const [x, y, rr] of blobs) { g.moveTo(x + rr, y); g.arc(x, y, rr, 0, Math.PI * 2); }
  g.rect(w * 0.14, h * 0.5, w * 0.72, h * 0.18);
  g.fill();
  // soft lit edge on top
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255,255,255,0.25)';
  for (const [x, y, rr] of blobs) { g.beginPath(); g.arc(x - rr * 0.2, y - rr * 0.25, rr * 0.7, 0, Math.PI * 2); g.fill(); }
  return c;
}

// A palm crown (fronds) as its own canvas, so it can sway without drawing every leaf again.
function crownSprite(look, size, seed, res) {
  const c = makeCanvas(Math.ceil(size * 2 * res), Math.ceil(size * 1.6 * res)), g = c.getContext('2d'), r = rnd(seed);
  g.scale(res, res);
  const cx = size, cy = size * 0.55;
  const fronds = 7 + Math.floor(r() * 3);
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI + (i / (fronds - 1)) * Math.PI + (r() - 0.5) * 0.3;
    const len = size * (0.75 + r() * 0.3);
    const droop = 0.35 + r() * 0.35;
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len * 0.55 + len * droop;
    const mx = cx + Math.cos(a) * len * 0.5, my = cy + Math.sin(a) * len * 0.5 - len * 0.12;
    const col = i % 2 ? look.palm.leaf : look.palm.leaf2;
    // leaflets along the frond
    g.strokeStyle = col;
    g.lineCap = 'round';
    for (let k = 1; k <= 12; k++) {
      const t = k / 13, it = 1 - t;
      const px = it * it * cx + 2 * it * t * mx + t * t * ex, py = it * it * cy + 2 * it * t * my + t * t * ey;
      const tx = 2 * it * (mx - cx) + 2 * t * (ex - mx), ty = 2 * it * (my - cy) + 2 * t * (ey - my);
      const tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
      const ll = size * 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.15));
      g.lineWidth = Math.max(1, size * 0.035 * (1 - t * 0.6));
      for (const sgn of [1, -1]) {
        g.beginPath(); g.moveTo(px, py);
        g.quadraticCurveTo(px + nx * ll * sgn * 0.6 + tx / tl * ll * 0.3, py + ny * ll * sgn * 0.6 + ll * 0.25, px + nx * ll * sgn + tx / tl * ll * 0.45, py + ny * ll * sgn + ll * 0.55);
        g.stroke();
      }
    }
    g.strokeStyle = look.palm.dark; g.lineWidth = Math.max(1, size * 0.03);
    g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
  }
  // coconuts
  g.fillStyle = look.palm.trunk2;
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(cx + (i - 1) * size * 0.07, cy + size * 0.07, size * 0.05, 0, Math.PI * 2); g.fill(); }
  return { canvas: c, ox: cx, oy: cy, w: size * 2, h: size * 1.6 };
}

// ---------- the scene ----------
export class Scene {
  constructor(mapId = 'classic') {
    this.setMap(mapId);
    this.caches = null;
    this.key = '';
  }

  setMap(id) {
    this.id = LOOKS[id] ? id : 'classic';
    this.look = LOOKS[this.id];
    this.key = '';
    const look = this.look, r = rnd(this.id.length * 977 + 13);
    // palms: [world x, depth, height, lean]
    this.palms = [
      [-150, 1.75, 250, -0.12], [-40, 2.4, 210, 0.08], [930, 1.8, 260, 0.14], [835, 2.5, 200, -0.05],
      ...(look.morePalms ? [[-260, 1.5, 300, -0.2], [1010, 1.55, 280, 0.2], [120, 3.4, 150, 0.1]] : [[60, 3.6, 140, 0.05]]),
    ];
    this.clouds = Array.from({ length: look.clouds.n }, (_, i) => ({
      x: -200 + r() * 1200, y: 20 + r() * 150 * (look.clouds.n > 6 ? 1.3 : 1), w: 120 + r() * 170, h: 45 + r() * 40, seed: 100 + i * 31, depth: 0.25 + r() * 0.5,
    }));
    this.stars = look.stars ? Array.from({ length: 110 }, () => ({ x: -300 + r() * 1400, y: r() * 260, s: 0.4 + r() * 1.2, p: r() * 6.28 })) : [];
    this.birds = Array.from({ length: look.birds }, (_, i) => ({ x: r() * 1000 - 100, y: 60 + r() * 120, v: 14 + r() * 10, p: r() * 6, s: 0.8 + r() * 0.5, d: i % 2 ? 1 : -1 }));
  }

  // Prepare cached layers for this view: world rectangle and pixel resolution.
  build(view, quality) {
    const key = `${this.id}|${view.x0.toFixed(1)}|${view.y0.toFixed(1)}|${view.x1.toFixed(1)}|${view.y1.toFixed(1)}|${view.res.toFixed(3)}|${quality}`;
    if (key === this.key) return;
    this.key = key;
    this.quality = quality;
    const m = 40; // margin for parallax
    const x0 = view.x0 - m, y0 = view.y0 - m, x1 = view.x1 + m, y1 = view.y1 + m, res = view.res;
    const mk = () => { const c = makeCanvas(Math.ceil((x1 - x0) * res), Math.ceil((y1 - y0) * res)); const g = c.getContext('2d'); g.setTransform(res, 0, 0, res, -x0 * res, -y0 * res); return [c, g]; };
    const [far, gf] = mk();
    this.drawFar(gf, x0, y0, x1, y1);
    const [near, gn] = mk();
    this.drawNear(gn, x0, y0, x1, y1);
    this.caches = { far, near, x0, y0, w: x1 - x0, h: y1 - y0 };
    const cr = Math.min(2, res);
    for (const c of this.clouds) c.sprite = cloudSprite(this.look, c.w, c.h, c.seed, cr);
    this.crowns = this.palms.map((p, i) => crownSprite(this.look, p[2] * 0.42 / p[1], 500 + i * 17, cr));
  }

  // sky, sun, stars, far clouds, horizon, sea
  drawFar(g, x0, y0, x1, y1) {
    const L = this.look;
    g.fillStyle = grad(g, 0, y0, 0, HZ + 4, L.sky);
    g.fillRect(x0, y0, x1 - x0, HZ - y0 + 4);
    for (const s of this.stars) { g.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * Math.sin(s.p) ** 2})`; g.fillRect(s.x, s.y, s.s, s.s); }
    if (L.sun) {
      const s = L.sun;
      const gl = g.createRadialGradient(s.x, s.y, s.r * 0.6, s.x, s.y, s.glowR);
      gl.addColorStop(0, s.glow); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fillRect(s.x - s.glowR, s.y - s.glowR, s.glowR * 2, s.glowR * 2);
      g.fillStyle = s.core; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill();
    }
    if (L.moon) {
      const s = L.moon;
      const gl = g.createRadialGradient(s.x, s.y, s.r, s.x, s.y, s.r * 6);
      gl.addColorStop(0, 'rgba(200,220,255,0.35)'); gl.addColorStop(1, 'rgba(200,220,255,0)');
      g.fillStyle = gl; g.fillRect(s.x - s.r * 6, s.y - s.r * 6, s.r * 12, s.r * 12);
      g.fillStyle = '#eef3ff'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(150,165,200,0.35)';
      for (const [dx, dy, rr] of [[-6, -4, 4], [5, 3, 3], [2, -8, 2.2], [-3, 7, 2.6]]) { g.beginPath(); g.arc(s.x + dx, s.y + dy, rr, 0, Math.PI * 2); g.fill(); }
    }
    // horizon: islands, headland, haze
    const r = rnd(7 + this.id.length);
    const isl = (cx, w, h, col) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(cx - w / 2, HZ + 1);
      const n = 9;
      for (let i = 0; i <= n; i++) { const t = i / n, x = cx - w / 2 + w * t; g.lineTo(x, HZ - h * Math.sin(Math.PI * t) ** 0.8 * (0.75 + r() * 0.35)); }
      g.lineTo(cx + w / 2, HZ + 1); g.fill();
    };
    isl(560, 260, 26, L.island[1]); isl(630, 120, 16, L.island[0]); isl(-30, 420, 38, L.island[0]); isl(1010, 300, 30, L.island[1]);
    if (L.volcano) {
      g.fillStyle = L.island[0]; g.beginPath(); g.moveTo(470, HZ + 1); g.lineTo(560, HZ - 62); g.lineTo(585, HZ - 60); g.lineTo(690, HZ + 1); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(574, HZ - 78, 12, 9, 0, 0, Math.PI * 2); g.ellipse(560, HZ - 95, 16, 11, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = grad(g, 0, HZ - 50, 0, HZ + 2, [[0, 'rgba(255,255,255,0)'], [1, L.haze]]);
    g.fillRect(x0, HZ - 50, x1 - x0, 52);
    // sea: from the horizon to the shore line
    const shore = groundY(2.25);
    g.fillStyle = grad(g, 0, HZ, 0, shore, L.sea);
    g.fillRect(x0, HZ, x1 - x0, shore - HZ + 2);
    // wave lines, closer = wider apart
    g.strokeStyle = L.glitter; g.globalAlpha = 0.18;
    for (let i = 0; i < 26; i++) {
      const t = i / 26, y = HZ + (shore - HZ) * t * t + 2;
      g.lineWidth = 0.4 + t * 1.2;
      g.beginPath();
      for (let x = x0; x < x1; x += 34 + t * 60) { const w = 8 + t * 30 + r() * 20; g.moveTo(x + r() * 20, y); g.lineTo(x + w, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
    if (L.mist) { g.fillStyle = grad(g, 0, HZ - 30, 0, shore, [[0, 'rgba(255,245,240,0)'], [0.4, 'rgba(255,245,240,0.55)'], [1, 'rgba(255,245,240,0.1)']]); g.fillRect(x0, HZ - 30, x1 - x0, shore - HZ + 30); }
    // reflection of sun or moon
    const src = L.sun || L.moon;
    if (src) {
      g.fillStyle = L.glitter;
      for (let i = 0; i < 60; i++) {
        const t = r(), y = HZ + 2 + (shore - HZ) * t * t;
        const spread = 10 + t * 70 + (L.sun && L.sun.y > 200 ? 30 : 0);
        g.globalAlpha = 0.25 + r() * 0.4;
        g.fillRect(src.x + (r() - 0.5) * spread * 2, y, 3 + r() * 14 * (0.4 + t), 1 + t * 1.5);
      }
      g.globalAlpha = 1;
    }
    // static far clouds (a soft band)
    g.globalAlpha = 0.5;
    for (let i = 0; i < 4; i++) {
      const cx = x0 + (x1 - x0) * (i + 0.5) / 4 + (r() - 0.5) * 80, cy = HZ - 18 - r() * 25;
      g.fillStyle = L.clouds.top; g.beginPath(); g.ellipse(cx, cy, 120 + r() * 80, 10 + r() * 8, 0, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }

  // beach, court, lines, catch nets, palms' trunks, props
  drawNear(g, x0, y0, x1, y1) {
    const L = this.look, shore = groundY(2.25);
    // wet sand at the waterline, dry sand towards us
    g.fillStyle = grad(g, 0, shore, 0, y1, [[0, L.wet], [0.06, L.sand[0][1]], [1, L.sand[1][1]]]);
    g.fillRect(x0, shore, x1 - x0, y1 - shore);
    // sand texture: speckles and ripples, denser close by
    const r = rnd(99 + this.id.length);
    const dots = this.quality === 'low' ? 500 : 1600;
    for (let i = 0; i < dots; i++) {
      const d = 0.62 + r() * 1.6, y = groundY(d), x = x0 + r() * (x1 - x0);
      if (y > y1) continue;
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(110,80,40,0.14)';
      const s = 0.6 + 1.6 / d;
      g.fillRect(x, y, s, s * 0.6);
    }
    g.strokeStyle = 'rgba(120,90,50,0.09)'; g.lineWidth = 1.2;
    for (let i = 0; i < 40; i++) {
      const d = 0.65 + r() * 1.4, y = groundY(d), x = x0 + r() * (x1 - x0), w = 30 + 60 / d;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 2 / d, x + w, y); g.stroke();
    }
    // dunes with grass at the sides, far back
    this.dune(g, -180, 2.0, 160, r); this.dune(g, 980, 2.0, 170, r);
    // props in the side areas and at the back
    for (const p of L.props) this.prop(g, p, r);
    // palm trunks (the crowns move and are drawn every frame)
    for (const pa of this.palms) this.trunk(g, pa);
    // the court
    const c = [P(0, 0, COURT_NEAR), P(FIELD_W, 0, COURT_NEAR), P(FIELD_W, 0, COURT_FAR), P(0, 0, COURT_FAR)];
    g.fillStyle = L.court;
    g.beginPath(); g.moveTo(...c[0]); for (const q of c.slice(1)) g.lineTo(...q); g.closePath(); g.fill();
    g.strokeStyle = L.courtEdge; g.lineWidth = 6; g.stroke();
    // raked sand inside the court
    g.save(); g.clip();
    g.strokeStyle = 'rgba(150,110,60,0.08)'; g.lineWidth = 1;
    for (let i = 0; i < 18; i++) { const d = COURT_NEAR + (COURT_FAR - COURT_NEAR) * (i / 17); const [a1, b1] = P(-50, 0, d), [a2] = P(FIELD_W + 50, 0, d); g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b1); g.stroke(); }
    g.restore();
    // boundary tapes
    const tape = (a, b, w) => { g.strokeStyle = L.tape; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.strokeStyle = L.tapeLight; g.lineWidth = w * 0.35; g.beginPath(); g.moveTo(a[0], a[1] - w * 0.2); g.lineTo(b[0], b[1] - w * 0.2); g.stroke(); };
    tape(c[3], c[2], 3.2); tape(c[0], c[1], 4.6); tape(c[0], c[3], 3.8); tape(c[1], c[2], 3.8);
    // anchors at the corners
    g.fillStyle = 'rgba(60,40,20,0.5)';
    for (const q of c) { g.beginPath(); g.ellipse(q[0], q[1], 3, 1.5, 0, 0, Math.PI * 2); g.fill(); }
    // catch nets at both ends of the field (the side walls of the game)
    for (const x of [0, FIELD_W]) this.catchNet(g, x, y0);
    // net shadow on the sand
    g.fillStyle = L.shadow;
    g.globalAlpha = 0.5;
    const sh = (L.light || 0) * 60;
    g.beginPath(); g.moveTo(...P(NETX0, 0, 0.88)); g.lineTo(...P(NETX0 + sh, 0, 0.88)); g.lineTo(...P(NETX0 + sh * 1.2, 0, 1.14)); g.lineTo(...P(NETX0, 0, 1.14)); g.closePath(); g.fill();
    g.globalAlpha = 1;
  }

  dune(g, x, d, w, r) {
    const L = this.look, [bx, by] = P(x, 0, d), s = 1 / d;
    g.fillStyle = L.sand[0][1];
    g.beginPath(); g.moveTo(bx - w * s, by); g.quadraticCurveTo(bx, by - 40 * s, bx + w * s, by); g.fill();
    g.strokeStyle = L.palm.leaf2; g.lineWidth = 1.2 * s;
    for (let i = 0; i < 40; i++) {
      const gx = bx - w * s * 0.8 + r() * w * s * 1.6, gy = by - 18 * s * Math.sin(Math.PI * ((gx - bx + w * s) / (2 * w * s)));
      const h = (8 + r() * 14) * s, lean = (r() - 0.5) * 6 * s;
      g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo(gx + lean * 0.3, gy - h * 0.6, gx + lean, gy - h); g.stroke();
    }
  }

  trunk(g, [x, d, h, lean]) {
    const L = this.look, [bx, by] = P(x, 0, d), s = 1 / d, th = h * s;
    const tx = bx + lean * th, ty = by - th;
    const w0 = 9 * s, w1 = 5 * s;
    g.fillStyle = grad(g, bx - w0, 0, bx + w0, 0, [[0, L.palm.trunk2], [0.45, L.palm.trunk], [1, L.palm.trunk2]]);
    g.beginPath();
    g.moveTo(bx - w0, by);
    g.quadraticCurveTo(bx + lean * th * 0.2 - w0, by - th * 0.6, tx - w1, ty);
    g.lineTo(tx + w1, ty);
    g.quadraticCurveTo(bx + lean * th * 0.2 + w0, by - th * 0.6, bx + w0, by);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.1 * s;
    for (let i = 1; i < 14; i++) {
      const t = i / 14, cx = bx + (tx - bx) * t + lean * th * 0.2 * Math.sin(Math.PI * t) * 0.6, cy = by - th * t, w = w0 + (w1 - w0) * t;
      g.beginPath(); g.moveTo(cx - w, cy + 1.5 * s); g.quadraticCurveTo(cx, cy - 1.5 * s, cx + w, cy + 1.5 * s); g.stroke();
    }
    // shadow at the foot
    g.fillStyle = L.shadow; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(bx + 6 * s, by + 1, 22 * s, 4 * s, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  }

  catchNet(g, x, y0 = 0) {
    const L = this.look, top = Math.max(640, GROUND_Y - y0 + 60); // poles reach out of the picture
    const a = P(x, 0, 0.86), b = P(x, 0, 1.18), at = P(x, top, 0.86), bt = P(x, top, 1.18);
    const pole = L.lit ? '#3a4660' : '#d8dde3', poleDark = L.lit ? '#222b3d' : '#9aa3ad';
    // mesh
    g.strokeStyle = L.lit ? 'rgba(150,180,230,0.16)' : 'rgba(40,50,60,0.13)'; g.lineWidth = 0.8;
    g.beginPath();
    for (let i = 0; i <= 16; i++) { const t = i / 16, d = 0.86 + 0.32 * t; const [px, py] = P(x, 0, d), [qx, qy] = P(x, top, d); g.moveTo(px, py); g.lineTo(qx, qy); }
    const rows = Math.round(top / 16);
    for (let k = 0; k <= rows; k++) { const h = (top * k) / rows; const [px, py] = P(x, h, 0.86), [qx, qy] = P(x, h, 1.18); g.moveTo(px, py); g.lineTo(qx, qy); }
    g.stroke();
    // poles
    for (const [p, q, w] of [[b, bt, 3.2], [a, at, 4.6]]) {
      g.strokeStyle = poleDark; g.lineWidth = w + 1.5; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke();
      g.strokeStyle = pole; g.lineWidth = w; g.beginPath(); g.moveTo(p[0] - 0.6, p[1]); g.lineTo(q[0] - 0.6, q[1]); g.stroke();
    }
    // bottom band
    g.strokeStyle = L.tape; g.lineWidth = 3; g.beginPath(); g.moveTo(...P(x, 14, 0.86)); g.lineTo(...P(x, 14, 1.18)); g.stroke();
  }

  prop(g, kind, r) {
    const L = this.look;
    if (kind === 'tower') {
      // lifeguard tower far left
      const [bx, by] = P(-120, 0, 1.6), s = 1 / 1.6;
      g.strokeStyle = L.silhouette ? L.palm.trunk2 : '#c9cdd2'; g.lineWidth = 4 * s;
      for (const dx of [-26, 26]) { g.beginPath(); g.moveTo(bx + dx * s, by); g.lineTo(bx + dx * 0.6 * s, by - 110 * s); g.stroke(); }
      g.lineWidth = 2.5 * s; g.beginPath(); g.moveTo(bx - 22 * s, by - 40 * s); g.lineTo(bx + 22 * s, by - 70 * s); g.moveTo(bx + 22 * s, by - 40 * s); g.lineTo(bx - 22 * s, by - 70 * s); g.stroke();
      g.fillStyle = L.silhouette ? L.palm.dark : '#e8473c'; g.fillRect(bx - 30 * s, by - 150 * s, 60 * s, 40 * s);
      g.fillStyle = L.silhouette ? L.palm.trunk2 : '#ffffff'; g.fillRect(bx - 30 * s, by - 134 * s, 60 * s, 8 * s);
      g.fillStyle = L.silhouette ? L.palm.dark : '#b93229'; g.beginPath(); g.moveTo(bx - 38 * s, by - 150 * s); g.lineTo(bx, by - 172 * s); g.lineTo(bx + 38 * s, by - 150 * s); g.fill();
    } else if (kind === 'umbrellaL' || kind === 'umbrellaR' || kind === 'umbrellaClosed') {
      const x = kind === 'umbrellaL' ? -60 : 880, d = 1.35, [bx, by] = P(x, 0, d), s = 1 / d;
      g.strokeStyle = L.silhouette ? L.palm.trunk2 : '#efe6d4'; g.lineWidth = 3 * s;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - 8 * s, by - 120 * s); g.stroke();
      if (kind === 'umbrellaClosed') {
        g.fillStyle = L.silhouette ? L.palm.dark : '#2a6fdb'; g.beginPath(); g.moveTo(bx - 8 * s, by - 128 * s); g.lineTo(bx - 14 * s, by - 70 * s); g.lineTo(bx - 2 * s, by - 70 * s); g.fill();
      } else {
        const cols = L.silhouette ? [L.palm.dark, L.palm.leaf] : ['#ff6f61', '#ffffff', '#ffd23a', '#ffffff'];
        const cx = bx - 8 * s, cy = by - 122 * s, R = 62 * s;
        for (let i = 0; i < 8; i++) {
          g.fillStyle = cols[i % cols.length];
          g.beginPath(); g.moveTo(cx, cy - 14 * s);
          const a0 = Math.PI + (i / 8) * Math.PI, a1 = Math.PI + ((i + 1) / 8) * Math.PI;
          g.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R * 0.35 + 10 * s);
          g.quadraticCurveTo(cx + Math.cos((a0 + a1) / 2) * R * 0.95, cy + Math.sin((a0 + a1) / 2) * R * 0.3 + 4 * s, cx + Math.cos(a1) * R, cy + Math.sin(a1) * R * 0.35 + 10 * s);
          g.closePath(); g.fill();
        }
        g.fillStyle = L.shadow; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(bx - 10 * s, by + 2, R * 0.9, 9 * s, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        // towel
        g.fillStyle = L.silhouette ? L.palm.dark : '#16b8b0'; g.save(); g.translate(bx + 30 * s, by + 18 * s); g.scale(1, 0.32); g.fillRect(-30 * s, -50 * s, 60 * s, 100 * s); g.restore();
      }
    } else if (kind === 'cooler') {
      const [bx, by] = P(-30, 0, 0.78), s = 1 / 0.78;
      g.fillStyle = '#2a6fdb'; g.fillRect(bx - 24 * s, by - 26 * s, 48 * s, 26 * s);
      g.fillStyle = '#ffffff'; g.fillRect(bx - 26 * s, by - 32 * s, 52 * s, 8 * s);
      g.fillStyle = L.shadow; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(bx + 4 * s, by + 2, 32 * s, 5 * s, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    } else if (kind === 'hut') {
      const [bx, by] = P(-170, 0, 1.9), s = 1 / 1.9;
      g.fillStyle = '#9a7650'; g.fillRect(bx - 50 * s, by - 70 * s, 100 * s, 70 * s);
      g.fillStyle = '#d8b56a'; g.beginPath(); g.moveTo(bx - 75 * s, by - 62 * s); g.lineTo(bx, by - 120 * s); g.lineTo(bx + 75 * s, by - 62 * s); g.fill();
      g.fillStyle = '#5a3f26'; g.fillRect(bx - 14 * s, by - 44 * s, 28 * s, 44 * s);
    } else if (kind === 'flowers') {
      for (let i = 0; i < 14; i++) {
        const [bx, by] = P(880 + r() * 120, 0, 1.25 + r() * 0.5), s = 1 / 1.3;
        g.fillStyle = L.palm.leaf; g.beginPath(); g.ellipse(bx, by - 6 * s, 12 * s, 7 * s, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = r() < 0.5 ? '#ff4f7b' : '#ffb13d'; g.beginPath(); g.arc(bx + (r() - 0.5) * 10 * s, by - 10 * s, 3.2 * s, 0, Math.PI * 2); g.fill();
      }
    } else if (kind === 'surf') {
      const [bx, by] = P(-70, 0, 1.25), s = 1 / 1.25;
      g.save(); g.translate(bx, by); g.rotate(-0.12);
      g.fillStyle = '#ff6f3c'; g.beginPath(); g.ellipse(0, -60 * s, 12 * s, 62 * s, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.fillRect(-1.5 * s, -120 * s, 3 * s, 118 * s); g.restore();
    } else if (kind === 'fire') {
      const [bx, by] = P(-110, 0, 1.4), s = 1 / 1.4;
      g.fillStyle = 'rgba(255,170,80,0.35)'; g.beginPath(); g.ellipse(bx, by, 60 * s, 14 * s, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3a2418'; g.fillRect(bx - 18 * s, by - 5 * s, 36 * s, 5 * s);
    } else if (kind === 'boat') {
      const [bx, by] = P(700, 0, 3.6), s = 1 / 3.6;
      g.fillStyle = '#e9e2d8'; g.beginPath(); g.moveTo(bx - 70 * s, by - 18 * s); g.lineTo(bx + 70 * s, by - 18 * s); g.lineTo(bx + 52 * s, by); g.lineTo(bx - 52 * s, by); g.fill();
      g.fillStyle = '#c0475a'; g.fillRect(bx - 70 * s, by - 22 * s, 140 * s, 5 * s);
    } else if (kind === 'flag') {
      const [bx, by] = P(900, 0, 1.5), s = 1 / 1.5;
      g.strokeStyle = '#d8dde3'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 170 * s); g.stroke();
    } else if (kind === 'floodlights') {
      for (const x of [-95, 895]) {
        const [bx, by] = P(x, 0, 1.3), s = 1 / 1.3;
        g.strokeStyle = '#2b3448'; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 360 * s); g.stroke();
        g.fillStyle = '#1b2233'; g.fillRect(bx - 28 * s, by - 376 * s, 56 * s, 20 * s);
        g.fillStyle = '#fff7dc';
        for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(bx - 20 * s + i * 13.3 * s, by - 366 * s, 4.5 * s, 0, Math.PI * 2); g.fill(); }
      }
    }
  }

  // ---------- drawing per frame ----------
  // far layer: cached sky and sea, moving clouds, glitter, birds
  drawBack(ctx, t, par, opts) {
    const C = this.caches;
    if (!C) return;
    ctx.drawImage(C.far, C.x0 + par, C.y0, C.w, C.h);
    const L = this.look, anim = opts.anim;
    for (const c of this.clouds) {
      const span = 1500;
      let x = c.x + (anim ? t * L.clouds.speed * c.depth * (L.wind || 1) : 0);
      x = ((((x + 400) % span) + span) % span) - 400;
      ctx.globalAlpha = L.clouds.alpha;
      ctx.drawImage(c.sprite, x + par * (1 + c.depth), c.y, c.w, c.h);
    }
    ctx.globalAlpha = 1;
    if (anim) {
      // shimmer on the water: thin lines sliding slowly
      const shore = groundY(2.25);
      ctx.fillStyle = L.glitter;
      for (let i = 0; i < 18; i++) {
        const tt = ((i * 0.618) % 1), y = HZ + 3 + (shore - HZ - 6) * tt * tt;
        const x = ((i * 137 + t * (6 + tt * 14)) % 1100) - 150;
        ctx.globalAlpha = (0.12 + 0.2 * Math.abs(Math.sin(t * 0.8 + i))) * (L.whitecaps ? 1.6 : 1);
        ctx.fillRect(x + par, y, 12 + tt * 40, 1 + tt);
      }
      ctx.globalAlpha = 1;
      for (const b of this.birds) {
        const x = ((b.x + t * b.v * b.d) % 1300 + 1300) % 1300 - 250, y = b.y + Math.sin(t * 0.7 + b.p) * 8, f = Math.sin(t * 7 + b.p) * 4 * b.s;
        ctx.strokeStyle = L.silhouette ? 'rgba(30,20,40,0.7)' : 'rgba(40,50,60,0.6)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x - 7 * b.s, y - f); ctx.quadraticCurveTo(x - 3 * b.s, y - 3 * b.s, x, y); ctx.quadraticCurveTo(x + 3 * b.s, y - 3 * b.s, x + 7 * b.s, y - f); ctx.stroke();
      }
    }
  }

  // near layer: cached beach and court, then foam and palm crowns
  drawGround(ctx, t, opts) {
    const C = this.caches;
    if (!C) return;
    const L = this.look;
    ctx.drawImage(C.near, C.x0, C.y0, C.w, C.h);
    // foam running up the beach
    const shore = groundY(2.25), run = opts.anim ? Math.sin(t * 0.9) * 3 + 3 : 3;
    ctx.fillStyle = L.foam;
    ctx.beginPath();
    ctx.moveTo(C.x0, shore - 1);
    for (let x = C.x0; x <= C.x0 + C.w; x += 24) ctx.lineTo(x, shore + run + Math.sin(x * 0.05 + t * 1.3) * 1.4);
    ctx.lineTo(C.x0 + C.w, shore - 3); ctx.closePath();
    ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
    // palm crowns, swaying with the wind
    for (let i = 0; i < this.palms.length; i++) {
      const [x, d, h, lean] = this.palms[i], cr = this.crowns?.[i];
      if (!cr) continue;
      const [bx, by] = P(x, 0, d), th = h / d, tx = bx + lean * th, ty = by - th;
      const sway = opts.anim ? Math.sin(t * 0.9 * (L.wind || 1) + i * 1.7) * 0.05 * (L.wind || 1) : 0;
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(sway);
      ctx.drawImage(cr.canvas, -cr.ox, -cr.oy, cr.w, cr.h);
      ctx.restore();
    }
    if (L.lit) {
      // floodlight pool on the court
      const g = ctx.createRadialGradient(400, 500, 40, 400, 500, 520);
      g.addColorStop(0, 'rgba(255,248,220,0.22)'); g.addColorStop(1, 'rgba(255,248,220,0)');
      ctx.fillStyle = g; ctx.fillRect(-200, 150, 1200, 450);
    }
  }

  // the net: posts, mesh, top tape (the top is the physical net top at y = 284, radius 7)
  drawNet(ctx, t, wobble) {
    const L = this.look;
    const far = 1.13, near = 0.89;
    const fx = NETX0 + 12, nx = NETX0; // the far post shows a little beside the near one
    const [fbx, fby] = [fx, groundY(far)], [nbx, nby] = [nx, groundY(near)];
    const topF = 284 - 1, topN = 284 + 1;
    const w = wobble || 0;
    // mesh between the posts
    ctx.save();
    ctx.beginPath(); ctx.moveTo(fx, topF + 4); ctx.lineTo(nx, topN + 4); ctx.lineTo(nx, topN + 84); ctx.lineTo(fx, topF + 72); ctx.closePath();
    ctx.fillStyle = L.lit ? 'rgba(10,20,40,0.35)' : 'rgba(20,30,40,0.18)'; ctx.fill();
    ctx.strokeStyle = L.lit ? 'rgba(220,235,255,0.45)' : 'rgba(30,35,45,0.55)'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) { const y = topF + 6 + i * 9 + w * Math.sin(i) * 0.6; ctx.moveTo(fx, y); ctx.lineTo(nx, y + 2 + i * 1.3); }
    for (let i = 0; i <= 4; i++) { const k = i / 4, x = fx + (nx - fx) * k; ctx.moveTo(x, topF + 4 + 2 * k); ctx.lineTo(x + w * 0.5, topF + 72 + 12 * k); }
    ctx.stroke();
    // bottom band of the net
    ctx.strokeStyle = '#f2f4f7'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(fx, topF + 72); ctx.lineTo(nx, topN + 84); ctx.stroke();
    ctx.restore();
    // posts
    const post = (x, y0, top, wd, dark) => {
      ctx.fillStyle = grad(ctx, x - wd, 0, x + wd, 0, [[0, dark ? '#7f8894' : '#9aa4b2'], [0.4, dark ? '#c9d0d8' : '#f2f5f8'], [1, dark ? '#6a7380' : '#8a95a3']]);
      ctx.fillRect(x - wd, top - 6, wd * 2, y0 - top + 6);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y0, wd * 2.2, wd * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = L.tape; ctx.fillRect(x - wd - 0.5, y0 - 56, wd * 2 + 1, 26);
    };
    post(fbx, fby, topF, 3.4, true);
    // the vertical part of the net (as thick as in the physics: 2 × 7 px)
    ctx.fillStyle = grad(ctx, NETX0 - 7, 0, NETX0 + 7, 0, [[0, 'rgba(255,255,255,0.15)'], [0.5, 'rgba(255,255,255,0.32)'], [1, 'rgba(255,255,255,0.1)']]);
    ctx.fillRect(NETX0 - 7, 290, 14, 200);
    post(nbx, nby, topN, 4.6, false);
    // the top tape seen end-on: a round white cable at the physical net top
    const g = ctx.createRadialGradient(NETX0 - 2.5, 284 - 2.5, 1, NETX0, 284, 8.5);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#e7ecf2'); g.addColorStop(1, '#9aa6b5');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(NETX0, 284, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(fx, topF); ctx.lineTo(NETX0, 284); ctx.lineTo(nx, topN); ctx.stroke();
  }

  // foreground: grass tufts in the corners outside the field and a soft vignette
  drawFront(ctx, t, view, opts) {
    const L = this.look;
    if (opts.quality !== 'low') {
      ctx.strokeStyle = L.palm.leaf2; ctx.lineCap = 'round';
      for (const [x, n] of [[-60, 9], [860, 10]]) {
        for (let i = 0; i < n; i++) {
          const gx = x + (i - n / 2) * 7 + Math.sin(i * 3.1) * 5, gy = 600, h = 24 + ((i * 37) % 20);
          const sway = opts.anim ? Math.sin(t * 1.4 + i) * 3 * (L.wind || 1) : 0;
          ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + sway * 0.4, gy - h * 0.6, gx + sway + (i % 2 ? 6 : -6), gy - h); ctx.stroke();
        }
      }
    }
  }
}

const NETX0 = 400;
