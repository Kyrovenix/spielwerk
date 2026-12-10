// Flight instruments on a 2D canvas over the 3D view: speed and altitude tapes, attitude
// indicator, heading tape with the bearing to the target, vertical speed, throttle, fuel,
// flaps, gear, g-load, wind, a minimap and the full world map (M).
import { WORLD, HALF, N, AIRPORTS, POIS, TOWNS, ROADS } from './terrain.js';
import { clamp } from './math.js';

const DEG = 180 / Math.PI;

// shaded relief of the height map, drawn once
export function makeMapImage(T, size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const img = x.createImageData(size, size);
  const step = (N - 1) / size;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const si = Math.min(N - 2, Math.floor(i * step)), sj = Math.min(N - 2, Math.floor(j * step));
    const h = T.h[sj * N + si];
    const dx = T.h[sj * N + si + 1] - h, dz = T.h[(sj + 1) * N + si] - h;
    const shade = clamp(0.82 + (-dx - dz) / 70, 0.45, 1.25);
    let r, g, b;
    if (h < 0) { const d = clamp(-h / 150, 0, 1); r = 38 - d * 18; g = 92 - d * 40; b = 138 - d * 40; }
    else if (h < 3) { r = 214; g = 196; b = 150; }
    else if (h > 2300) { r = 236; g = 240; b = 246; }
    else { const t = clamp(h / 1600, 0, 1); r = 92 + t * 60; g = 132 + t * 6; b = 72 + t * 50; }
    const k = (j * size + i) * 4;
    const sh = h < 0 ? 1 : shade;
    img.data[k] = r * sh; img.data[k + 1] = g * sh; img.data[k + 2] = b * sh; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // roads and towns
  x.strokeStyle = 'rgba(70,70,70,0.7)'; x.lineWidth = 1.5;
  const m = (v) => ((v + HALF) / WORLD) * size;
  for (const r of ROADS) { x.beginPath(); r.pts.forEach(([px, pz], i) => (i ? x.lineTo(m(px), m(pz)) : x.moveTo(m(px), m(pz)))); x.stroke(); }
  for (const t of TOWNS) { x.fillStyle = t.kind === 'industry' ? 'rgba(120,110,100,0.55)' : 'rgba(200,120,90,0.45)'; x.beginPath(); x.arc(m(t.x), m(t.z), (t.r / WORLD) * size * 0.8, 0, Math.PI * 2); x.fill(); }
  return c;
}

export class Hud {
  constructor(canvas) {
    this.c = canvas;
    this.x = canvas.getContext('2d');
    this.w = 1; this.h = 1; this.dpr = 1;
  }
  resize(w, h) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w; this.h = h;
    this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr);
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  // s: everything the instruments show
  draw(s, mapImg) {
    const x = this.x;
    this.clear();
    if (!s) return;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const W = this.w, H = this.h;
    const k = clamp(Math.min(W / 1100, H / 680), 0.62, 1.25);
    x.save();
    x.translate(W / 2, H - 12 * k);
    x.scale(k, k);
    // ---- background plate ----
    plate(x, -330, -168, 660, 160);
    // attitude indicator
    attitude(x, 0, -88, 70, s.pitch, s.bank, s.fpa, s.avionik);
    // speed tape
    tape(x, -235, -152, 74, 130, s.ias * 3.6, 10, 'km/h', s.vsWarn, s.vne ? s.vne * 3.6 : null, s.vs ? s.vs * 3.6 : null);
    // altitude tape
    tape(x, 161, -152, 74, 130, s.alt, 50, 'm', false, null, null, s.agl);
    // heading strip above the attitude
    heading(x, -105, -166, 210, 22, s.hdg, s.bearing);
    // right column: vertical speed, g, AoA
    vsi(x, 250, -152, 30, 130, s.vsi);
    // left column: throttle and fuel
    bar(x, -312, -152, 14, 130, s.throttle, '#ffd23a', 'SCHUB', s.thrustPct);
    bar(x, -290, -152, 14, 130, s.fuelPct, s.fuelPct < 0.15 ? '#ff6a5a' : '#4cc3ff', s.battery ? 'AKKU' : 'TANK');
    x.restore();
    // ---- status line (top centre) ----
    const items = [];
    items.push(['FW', s.gearText, s.gearCol]);
    items.push(['KL', s.flapsText, s.flaps > 0 ? '#ffd23a' : '#a3b4cd']);
    if (s.trim) items.push(['TR', (s.trim > 0 ? '+' : '') + Math.round(s.trim * 100), '#a3b4cd']);
    if (s.brake) items.push(['BR', 'AN', '#ff6a5a']);
    if (s.airbrake) items.push(['LB', 'AUS', '#ffd23a']);
    if (s.ap) items.push(['AP', s.ap, '#3fd18b']);
    if (s.tilt != null) items.push(['DÜSE', Math.round(s.tilt) + '°', '#4cc3ff']);
    if (s.mouse) items.push(['MAUS', 'AN', '#4cc3ff']);
    x.save();
    x.translate(W / 2, H - 200 * k);
    x.scale(k, k);
    let tw = 0;
    x.font = '700 12px Archivo, sans-serif';
    const widths = items.map(([a, b]) => x.measureText(a + ' ' + b).width + 20);
    tw = widths.reduce((p, v) => p + v + 6, -6);
    let px = -tw / 2;
    items.forEach(([a, b, col], i) => {
      roundRect(x, px, -12, widths[i], 22, 6); x.fillStyle = 'rgba(9,14,23,0.72)'; x.fill();
      x.fillStyle = '#7084a3'; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillText(a, px + 9, 0);
      x.fillStyle = col; x.fillText(b, px + 9 + x.measureText(a + ' ').width, 0);
      px += widths[i] + 6;
    });
    x.restore();
    // ---- wind and g (bottom right) ----
    x.save();
    x.translate(W - 86 * k, H - 96 * k);
    x.scale(k, k);
    plate(x, -70, -70, 140, 140, 70);
    windArrow(x, s.windDir - s.hdg, s.windSpeed);
    x.fillStyle = '#eef3fb'; x.font = '800 15px "Barlow Condensed", sans-serif'; x.textAlign = 'center';
    x.fillText(`${Math.round(s.windSpeed * 3.6)} km/h`, 0, 40);
    x.fillStyle = '#7084a3'; x.font = '700 10px Archivo, sans-serif';
    x.fillText('WIND', 0, -48);
    x.fillStyle = Math.abs(s.g) > (s.glim || 6) * 0.85 ? '#ff6a5a' : '#a3b4cd';
    x.font = '700 11px Archivo, sans-serif';
    x.fillText(`${s.g.toFixed(1)} g`, 0, 56);
    x.restore();
    // ---- minimap (bottom left) ----
    if (mapImg) minimap(x, 86 * k + 4, H - 96 * k, 78 * k, s, mapImg);
    // ---- target ----
    if (s.target) {
      x.save();
      x.translate(W / 2, 14);
      x.font = '700 13px Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'top';
      const t = `${s.target.label} · ${s.target.dist}`;
      const w = x.measureText(t).width + 26;
      roundRect(x, -w / 2, 0, w, 24, 8); x.fillStyle = 'rgba(9,14,23,0.72)'; x.fill();
      x.fillStyle = '#ffd23a'; x.fillText(t, 0, 5);
      x.restore();
      // arrow at the screen edge when the target is off screen
      if (s.target.screen) {
        const sp = s.target.screen;
        if (sp.off) {
          const a = Math.atan2(sp.y - H / 2, sp.x - W / 2);
          const r = Math.min(W, H) * 0.42;
          x.save(); x.translate(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); x.rotate(a);
          x.fillStyle = '#ffd23a'; x.beginPath(); x.moveTo(16, 0); x.lineTo(-8, -10); x.lineTo(-8, 10); x.closePath(); x.fill(); x.restore();
        } else {
          x.strokeStyle = '#ffd23a'; x.lineWidth = 2;
          x.beginPath(); x.moveTo(sp.x - 12, sp.y); x.lineTo(sp.x, sp.y - 12); x.lineTo(sp.x + 12, sp.y); x.lineTo(sp.x, sp.y + 12); x.closePath(); x.stroke();
        }
      }
    }
    // crosshair for the on-board camera
    if (s.camView) {
      x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 1.5;
      const cx = W / 2, cy = H / 2, r = Math.min(W, H) * 0.35;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.beginPath(); x.moveTo(cx + a * r, cy + b * r * 0.6 - b * 30); x.lineTo(cx + a * r, cy + b * r * 0.6); x.lineTo(cx + a * r - a * 30, cy + b * r * 0.6); x.stroke(); }
      x.beginPath(); x.arc(cx, cy, 6, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#ff6a5a'; x.font = '800 13px Archivo, sans-serif'; x.textAlign = 'left';
      x.fillText('● BORDKAMERA  ·  P = Foto', 18, 26);
    }
  }
}

function plate(x, px, py, w, h, r = 14) { roundRect(x, px, py, w, h, r); x.fillStyle = 'rgba(9,14,23,0.62)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,0.1)'; x.lineWidth = 1; x.stroke(); }
function roundRect(x, px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }

function attitude(x, cx, cy, r, pitch, bank, fpa, avionik) {
  x.save();
  x.translate(cx, cy);
  x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.clip();
  x.rotate(-bank / DEG);
  const ppd = r / 30; // pixels per degree
  const y0 = pitch * ppd;
  x.fillStyle = '#3d7fc6'; x.fillRect(-r * 2, -r * 3 + y0, r * 4, r * 3);
  x.fillStyle = '#8a5a32'; x.fillRect(-r * 2, y0, r * 4, r * 3);
  x.strokeStyle = '#fff'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(-r * 2, y0); x.lineTo(r * 2, y0); x.stroke();
  x.lineWidth = 1.2; x.fillStyle = '#fff'; x.font = '700 9px Archivo, sans-serif'; x.textAlign = 'right'; x.textBaseline = 'middle';
  for (let d = -60; d <= 60; d += 5) {
    if (!d) continue;
    const yy = y0 - d * ppd, w = d % 10 ? 10 : 22;
    x.beginPath(); x.moveTo(-w, yy); x.lineTo(w, yy); x.stroke();
    if (!(d % 10)) x.fillText(Math.abs(d), -w - 3, yy);
  }
  x.restore();
  // bank scale
  x.save();
  x.translate(cx, cy);
  x.strokeStyle = '#fff'; x.lineWidth = 1.5;
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const t = (a - 90) / DEG, l = a % 30 ? 6 : 10;
    x.beginPath(); x.moveTo(Math.cos(t) * (r - 2), Math.sin(t) * (r - 2)); x.lineTo(Math.cos(t) * (r - 2 - l), Math.sin(t) * (r - 2 - l)); x.stroke();
  }
  x.rotate(-bank / DEG);
  x.fillStyle = '#ffd23a'; x.beginPath(); x.moveTo(0, -r + 13); x.lineTo(-6, -r + 22); x.lineTo(6, -r + 22); x.closePath(); x.fill();
  x.restore();
  // aircraft symbol
  x.save(); x.translate(cx, cy);
  x.strokeStyle = '#ffd23a'; x.lineWidth = 4; x.lineCap = 'round';
  x.beginPath(); x.moveTo(-34, 0); x.lineTo(-12, 0); x.lineTo(-6, 7); x.moveTo(34, 0); x.lineTo(12, 0); x.lineTo(6, 7); x.stroke();
  x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(0, 0, 3, 0, Math.PI * 2); x.fill();
  // flight path marker with avionics
  if (avionik && Number.isFinite(fpa)) {
    const yy = (pitch - fpa) * (r / 30);
    if (Math.abs(yy) < r - 8) { x.strokeStyle = '#3fd18b'; x.lineWidth = 2; x.beginPath(); x.arc(0, yy, 6, 0, Math.PI * 2); x.moveTo(-14, yy); x.lineTo(-6, yy); x.moveTo(6, yy); x.lineTo(14, yy); x.moveTo(0, yy - 6); x.lineTo(0, yy - 11); x.stroke(); }
  }
  x.restore();
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 2; x.stroke();
}

function tape(x, px, py, w, h, val, step, unit, warn, red, trend, agl) {
  x.save();
  roundRect(x, px, py, w, h, 8); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fill();
  x.beginPath(); x.rect(px, py, w, h); x.clip();
  const cy = py + h / 2, ppu = 2.4 / (step / 10);
  x.strokeStyle = 'rgba(255,255,255,0.75)'; x.fillStyle = '#d4deeb'; x.lineWidth = 1;
  x.font = '600 11px "Barlow Condensed", Archivo, sans-serif'; x.textAlign = 'right'; x.textBaseline = 'middle';
  const first = Math.floor((val - h / 2 / ppu) / step) * step;
  for (let v = first; v < val + h / 2 / ppu + step; v += step) {
    const yy = cy - (v - val) * ppu;
    const major = Math.round(v / step) % 2 === 0;
    x.beginPath(); x.moveTo(px + w - (major ? 12 : 7), yy); x.lineTo(px + w, yy); x.stroke();
    if (major && v >= 0) x.fillText(String(Math.round(v)), px + w - 15, yy);
  }
  if (red != null) { const yy = cy - (red - val) * ppu; x.fillStyle = 'rgba(255,90,74,0.55)'; x.fillRect(px + w - 5, yy - 400, 5, 400); }
  if (trend) { x.fillStyle = '#3fd18b'; const ty = clamp(-trend * ppu * 6, -h / 2, h / 2); x.fillRect(px + w - 3, Math.min(cy, cy + ty), 3, Math.abs(ty)); }
  x.restore();
  // value box
  x.save();
  roundRect(x, px - 4, cy - 15, w + 8, 30, 6); x.fillStyle = warn ? '#7a1f18' : '#0b1220'; x.fill();
  x.strokeStyle = warn ? '#ff6a5a' : '#ffd23a'; x.lineWidth = 1.5; x.stroke();
  x.fillStyle = '#fff'; x.font = '800 19px "Barlow Condensed", Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(String(Math.round(val)), px + w / 2, cy + 1);
  x.fillStyle = '#7084a3'; x.font = '700 9px Archivo, sans-serif';
  x.fillText(unit, px + w / 2, py - 7);
  if (agl != null) { x.fillStyle = '#a3b4cd'; x.font = '700 10px Archivo, sans-serif'; x.fillText(`${Math.round(agl)} m ü. G.`, px + w / 2, py + h + 9); }
  x.restore();
}

function heading(x, px, py, w, h, hdg, bearing) {
  x.save();
  roundRect(x, px, py, w, h, 6); x.fillStyle = 'rgba(0,0,0,0.4)'; x.fill();
  x.beginPath(); x.rect(px, py, w, h); x.clip();
  const cx = px + w / 2, ppd = 2.2;
  x.strokeStyle = 'rgba(255,255,255,0.7)'; x.fillStyle = '#d4deeb'; x.font = '700 10px Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const names = { 0: 'N', 90: 'O', 180: 'S', 270: 'W' };
  for (let d = Math.floor((hdg - 50) / 5) * 5; d <= hdg + 50; d += 5) {
    const xx = cx + (d - hdg) * ppd, n = ((d % 360) + 360) % 360;
    x.beginPath(); x.moveTo(xx, py + h); x.lineTo(xx, py + h - (n % 10 ? 4 : 7)); x.stroke();
    if (!(n % 30)) x.fillText(names[n] || String(n / 10), xx, py + 8);
  }
  if (bearing != null) {
    let d = ((bearing - hdg + 540) % 360) - 180;
    d = clamp(d, -46, 46);
    const xx = cx + d * ppd;
    x.fillStyle = '#ffd23a'; x.beginPath(); x.moveTo(xx, py + h - 1); x.lineTo(xx - 6, py + h - 10); x.lineTo(xx + 6, py + h - 10); x.closePath(); x.fill();
  }
  x.restore();
  x.fillStyle = '#ffd23a'; x.fillRect(px + w / 2 - 1, py - 4, 2, 6);
  x.font = '800 12px "Barlow Condensed", Archivo, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff';
  x.fillText(String(Math.round(((hdg % 360) + 360) % 360)).padStart(3, '0') + '°', px + w / 2, py - 10);
}

function vsi(x, px, py, w, h, vs) {
  x.save();
  roundRect(x, px, py, w, h, 6); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fill();
  const cy = py + h / 2, k = (h / 2 - 6) / 15;
  x.strokeStyle = 'rgba(255,255,255,0.5)';
  for (const v of [-15, -10, -5, 0, 5, 10, 15]) { const yy = cy - v * k; x.beginPath(); x.moveTo(px + 3, yy); x.lineTo(px + (v ? 8 : 12), yy); x.stroke(); }
  const yy = cy - clamp(vs, -15, 15) * k;
  x.strokeStyle = vs < -6 ? '#ff6a5a' : '#3fd18b'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(px + w - 4, cy); x.lineTo(px + 6, yy); x.stroke();
  x.fillStyle = '#fff'; x.font = '700 10px Archivo, sans-serif'; x.textAlign = 'center';
  x.fillText((vs >= 0 ? '+' : '') + vs.toFixed(1), px + w / 2, py + h + 11);
  x.fillStyle = '#7084a3'; x.font = '700 9px Archivo, sans-serif'; x.fillText('m/s', px + w / 2, py - 7);
  x.restore();
}

function bar(x, px, py, w, h, v, col, label, v2) {
  x.save();
  roundRect(x, px, py, w, h, 4); x.fillStyle = 'rgba(0,0,0,0.4)'; x.fill();
  const f = clamp(v, 0, 1);
  x.fillStyle = col; x.fillRect(px + 2, py + 2 + (h - 4) * (1 - f), w - 4, (h - 4) * f);
  if (v2 != null) { x.fillStyle = '#fff'; x.fillRect(px, py + 2 + (h - 4) * (1 - clamp(v2, 0, 1)) - 1, w, 2); }
  x.fillStyle = '#7084a3'; x.font = '700 8px Archivo, sans-serif'; x.textAlign = 'center';
  x.save(); x.translate(px + w / 2, py + h + 10); x.font = '700 7px Archivo, sans-serif'; x.fillText(label, 0, 0); x.restore();
  x.fillStyle = '#fff'; x.font = '700 9px Archivo, sans-serif'; x.fillText(Math.round(f * 100), px + w / 2, py - 5);
  x.restore();
}

function windArrow(x, rel, speed) {
  x.save();
  x.rotate((rel + 180) / DEG);
  x.strokeStyle = '#4cc3ff'; x.fillStyle = '#4cc3ff'; x.lineWidth = 3;
  const l = 12 + clamp(speed / 15, 0, 1) * 16;
  x.beginPath(); x.moveTo(0, l); x.lineTo(0, -l); x.stroke();
  x.beginPath(); x.moveTo(0, -l - 8); x.lineTo(-7, -l + 3); x.lineTo(7, -l + 3); x.closePath(); x.fill();
  x.restore();
  x.strokeStyle = 'rgba(255,255,255,0.15)'; x.beginPath(); x.arc(0, 0, 34, 0, Math.PI * 2); x.stroke();
}

function minimap(x, cx, cy, r, s, img) {
  x.save();
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.closePath();
  x.fillStyle = '#0b1220'; x.fill();
  x.clip();
  const range = 5000; // metres across the radius
  const sc = r / range;
  x.translate(cx, cy);
  x.rotate(-s.hdg / DEG);
  const px = (s.x + HALF) / WORLD * img.width, pz = (s.z + HALF) / WORLD * img.height;
  const k = (WORLD / img.width) * sc;
  x.drawImage(img, -px * k, -pz * k, img.width * k, img.height * k);
  // airports
  for (const a of AIRPORTS) {
    const ax = (a.x - s.x) * sc, az = (a.z - s.z) * sc;
    if (Math.hypot(ax, az) > r * 1.5) continue;
    x.strokeStyle = a.type === 'water' ? '#4cc3ff' : '#ffffff'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(ax - a.ux * a.len * sc / 2, az - a.uz * a.len * sc / 2); x.lineTo(ax + a.ux * a.len * sc / 2, az + a.uz * a.len * sc / 2); x.stroke();
  }
  if (s.targetPos) {
    const tx = (s.targetPos.x - s.x) * sc, tz = (s.targetPos.z - s.z) * sc;
    const d = Math.hypot(tx, tz);
    const m = d > r - 8 ? (r - 8) / d : 1;
    x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(tx * m, tz * m, 5, 0, Math.PI * 2); x.fill();
  }
  x.restore();
  // own aircraft
  x.save(); x.translate(cx, cy);
  x.fillStyle = '#ffd23a'; x.beginPath(); x.moveTo(0, -8); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.3)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke();
  // north marker
  const na = -s.hdg / DEG - Math.PI / 2;
  x.fillStyle = '#fff'; x.font = '800 11px Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('N', Math.cos(na) * (r - 10), Math.sin(na) * (r - 10));
  x.restore();
}

// the full map: draws into a canvas element; o: { craft {x,z,hdg}, target, route, waypoint, discovered }
export function drawWorldMap(cv, img, o, view) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const x = cv.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.fillStyle = '#0d2a42'; x.fillRect(0, 0, W, H);
  const size = Math.min(W, H) * 0.96 * view.zoom;
  const ox = W / 2 - size / 2 + view.px, oz = H / 2 - size / 2 + view.pz;
  const m = (v) => ((v + HALF) / WORLD) * size;
  x.drawImage(img, ox, oz, size, size);
  x.save(); x.translate(ox, oz);
  // grid every 2 km
  x.strokeStyle = 'rgba(255,255,255,0.07)'; x.lineWidth = 1;
  for (let g = -HALF; g <= HALF; g += 2000) { x.beginPath(); x.moveTo(m(g), 0); x.lineTo(m(g), size); x.stroke(); x.beginPath(); x.moveTo(0, m(g)); x.lineTo(size, m(g)); x.stroke(); }
  // POIs
  x.font = '600 11px Archivo, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
  for (const p of POIS) {
    const found = o.discovered?.[p.id];
    x.fillStyle = found ? '#3fd18b' : 'rgba(255,255,255,0.55)';
    x.beginPath(); x.arc(m(p.x), m(p.z), 4, 0, Math.PI * 2); x.fill();
    if (view.zoom > 1.3 || found) x.fillText(p.name, m(p.x) + 7, m(p.z));
  }
  // airports
  for (const a of AIRPORTS) {
    const ax = m(a.x), az = m(a.z), L = (a.len / WORLD) * size;
    x.strokeStyle = a.type === 'water' ? '#4cc3ff' : '#ffffff'; x.lineWidth = Math.max(3, (a.wid / WORLD) * size * 4);
    x.beginPath(); x.moveTo(ax - a.ux * L / 2, az - a.uz * L / 2); x.lineTo(ax + a.ux * L / 2, az + a.uz * L / 2); x.stroke();
    x.fillStyle = '#fff'; x.font = '700 12px Archivo, sans-serif';
    x.fillText(a.name, ax + 10, az - 10);
    x.fillStyle = '#a3b4cd'; x.font = '600 10.5px Archivo, sans-serif';
    x.fillText(`${a.label} · ${a.elev} m${a.hangar ? ' · Hangar' : ''}`, ax + 10, az + 4);
  }
  // route and targets
  if (o.craft && o.target) {
    x.setLineDash([8, 6]); x.strokeStyle = '#ffd23a'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(m(o.craft.x), m(o.craft.z)); x.lineTo(m(o.target.x), m(o.target.z)); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(m(o.target.x), m(o.target.z), 7, 0, Math.PI * 2); x.fill();
  }
  for (const t of o.extra || []) { x.strokeStyle = t.color || '#e05a9c'; x.lineWidth = 2; x.beginPath(); x.arc(m(t.x), m(t.z), 8, 0, Math.PI * 2); x.stroke(); }
  if (o.waypoint) { x.strokeStyle = '#4cc3ff'; x.lineWidth = 2.5; x.beginPath(); x.arc(m(o.waypoint.x), m(o.waypoint.z), 9, 0, Math.PI * 2); x.moveTo(m(o.waypoint.x) - 14, m(o.waypoint.z)); x.lineTo(m(o.waypoint.x) + 14, m(o.waypoint.z)); x.moveTo(m(o.waypoint.x), m(o.waypoint.z) - 14); x.lineTo(m(o.waypoint.x), m(o.waypoint.z) + 14); x.stroke(); }
  if (o.craft) {
    x.save(); x.translate(m(o.craft.x), m(o.craft.z)); x.rotate(o.craft.hdg / DEG);
    x.fillStyle = '#ffd23a'; x.strokeStyle = '#000'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(0, -11); x.lineTo(8, 8); x.lineTo(0, 4); x.lineTo(-8, 8); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }
  x.restore();
  // scale bar
  const km = size / (WORLD / 1000);
  x.fillStyle = '#fff'; x.fillRect(20, H - 24, km * 2, 3);
  x.font = '600 11px Archivo, sans-serif'; x.textAlign = 'left'; x.fillText('2 km', 20, H - 34);
  return { ox, oz, size };
}
