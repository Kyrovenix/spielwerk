import * as THREE from 'three';
import { mulberry } from './common.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, aniso, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(g, w, h, n, rnd, base, spread, alpha) {
  for (let i = 0; i < n; i++) {
    const v = base + ((rnd() - 0.5) * spread) | 0;
    g.fillStyle = `rgba(${v},${v + 3},${v + 8},${alpha})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

// Road textures span the full road width in u (0..1) and repeat every 10 m in v.
// Canvas top = forward (v increases toward the canvas top with flipY).
export function makeTextures(aniso = 4, night = false) {
  const rnd = mulberry(1234);
  const T = {};

  let [c, g] = canvas(256, 256);
  g.fillStyle = night ? '#2a2d48' : '#a8afb9';
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 3000, rnd, night ? 50 : 168, 50, 0.22);
  g.fillStyle = night ? 'rgba(120,110,255,0.35)' : 'rgba(55,62,74,0.32)';
  g.fillRect(0, 0, 256, 2);
  g.fillStyle = night ? '#44f0ff' : '#f6f8fa';
  g.fillRect(5, 0, 7, 256);
  g.fillRect(244, 0, 7, 256);
  g.fillStyle = night ? 'rgba(255,60,220,0.6)' : 'rgba(255,255,255,0.55)';
  g.fillRect(126, 64, 4, 128);
  T.road = toTex(c, aniso);

  [c, g] = canvas(256, 256);
  g.fillStyle = '#cdeeff';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.25 + rnd() * 0.5})`;
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    const x = rnd() * 256, y = rnd() * 256;
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 50);
    g.stroke();
  }
  g.fillStyle = 'rgba(80,150,200,0.35)';
  g.fillRect(0, 0, 256, 2);
  g.fillStyle = '#7fd4ff';
  g.fillRect(5, 0, 7, 256);
  g.fillRect(244, 0, 7, 256);
  T.ice = toTex(c, aniso);

  [c, g] = canvas(256, 256);
  g.fillStyle = '#d6b06a';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 9) {
    g.strokeStyle = `rgba(150,105,50,${0.15 + rnd() * 0.15})`;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 3);
    g.stroke();
  }
  for (let i = 0; i < 2000; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,240,200,0.35)' : 'rgba(120,80,40,0.3)';
    g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  T.sand = toTex(c, aniso);

  [c, g] = canvas(256, 256);
  g.fillStyle = '#ff6a1a';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffd23a';
  for (const y0 of [40, 168]) {
    g.beginPath();
    g.moveTo(28, y0 + 70); g.lineTo(128, y0); g.lineTo(228, y0 + 70);
    g.lineTo(228, y0 + 100); g.lineTo(128, y0 + 30); g.lineTo(28, y0 + 100);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#2b1606';
  g.fillRect(0, 0, 10, 256);
  g.fillRect(246, 0, 10, 256);
  T.boost = toTex(c, aniso);

  [c, g] = canvas(256, 256);
  g.fillStyle = '#12c46e';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#eafff3';
  for (const x0 of [64, 192]) {
    g.beginPath();
    g.moveTo(x0, 40); g.lineTo(x0 + 40, 110); g.lineTo(x0 + 16, 110); g.lineTo(x0 + 16, 210);
    g.lineTo(x0 - 16, 210); g.lineTo(x0 - 16, 110); g.lineTo(x0 - 40, 110);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#063d22';
  g.fillRect(0, 0, 10, 256);
  g.fillRect(246, 0, 10, 256);
  T.jump = toTex(c, aniso);

  [c, g] = canvas(64, 64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
    g.fillRect(x * 8, y * 8, 8, 8);
  }
  T.checker = toTex(c, aniso);
  T.checker.magFilter = THREE.NearestFilter;

  [c, g] = canvas(64, 64);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#141414' : '#ffd21f';
    g.beginPath();
    g.moveTo(i * 32 - 32, 64); g.lineTo(i * 32, 0); g.lineTo(i * 32 + 32, 0); g.lineTo(i * 32, 64);
    g.closePath();
    g.fill();
  }
  T.hazard = toTex(c, aniso);

  [c, g] = canvas(256, 256);
  g.fillStyle = '#0a0b1f';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(122,92,255,0.55)';
  g.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  T.grid = toTex(c, aniso);

  return T;
}

export function bannerTexture(text, kind, aniso = 4) {
  const [c, g] = canvas(1024, 128);
  if (kind === 'finish' || kind === 'start') {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 32; x++) {
      g.fillStyle = (x + y) % 2 ? '#111318' : '#f5f6f8';
      g.fillRect(x * 32, y * 32, 32, 32);
    }
    g.fillStyle = 'rgba(17,19,24,0.82)';
    g.fillRect(300, 14, 424, 100);
  } else {
    g.fillStyle = '#1d4dff';
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = '#ffffff22';
    for (let x = -128; x < 1024; x += 64) {
      g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 40, 0); g.lineTo(x + 64, 0); g.lineTo(x + 24, 128); g.closePath(); g.fill();
    }
  }
  g.fillStyle = '#ffffff';
  g.font = 'italic 800 76px Saira, "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 512, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
