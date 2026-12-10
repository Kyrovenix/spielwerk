// Playfield artwork, painted once per size into the static layers: the theme picture of
// each table, walls, rails, posts, rollovers, slingshot plastics, inserts and the ramps.
// All drawing happens in table millimetres; the caller sets the transform.
import { CX, CY, RO } from './tables/shell.js';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export const FONT = "'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif";
export const FONT_B = "'Archivo', 'Segoe UI', system-ui, sans-serif";

export function cabinetPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(12, 1080);
  ctx.lineTo(12, CY);
  ctx.arc(CX, CY, RO, Math.PI, Math.PI * 2);
  ctx.lineTo(530, 1080);
  ctx.closePath();
}

function poly(ctx, pts, close) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

export function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// ---------------------------------------------------------------------------------------
// theme pictures
const THEMES = {
  neon(ctx, T) {
    const th = T.theme, r = rng(7);
    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, '#0b0626'); g.addColorStop(0.45, '#1a0b3d'); g.addColorStop(0.62, '#2a0b45'); g.addColorStop(1, '#07041a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 540, 1080);
    // synthwave sun behind the bumpers
    const sun = ctx.createLinearGradient(0, 160, 0, 420);
    sun.addColorStop(0, '#ffd23a'); sun.addColorStop(0.5, '#ff4fa8'); sun.addColorStop(1, '#7b2bff');
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.beginPath(); ctx.arc(255, 300, 150, 0, Math.PI * 2); ctx.fillStyle = sun; ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#12082e';
    for (let i = 0; i < 9; i++) ctx.fillRect(100, 330 + i * 15 + i * i * 0.6, 310, 3 + i * 0.7);
    ctx.restore();
    // skyline
    ctx.save();
    let x = 40;
    while (x < 480) {
      const w = 22 + r() * 34, h = 60 + r() * 150, top = 560 - h;
      ctx.fillStyle = r() < 0.5 ? '#160b35' : '#1d0e42';
      ctx.fillRect(x, top, w, h);
      ctx.fillStyle = hexA(r() < 0.5 ? th.accent2 : th.accent, 0.35);
      ctx.fillRect(x, top, w, 2);
      for (let wy = top + 8; wy < 556; wy += 9) for (let wx = x + 4; wx < x + w - 4; wx += 7) if (r() < 0.3) { ctx.fillStyle = r() < 0.7 ? 'rgba(255, 214, 120, 0.35)' : hexA(th.accent2, 0.5); ctx.fillRect(wx, wy, 3, 4); }
      if (r() < 0.25) { ctx.fillStyle = hexA(th.accent, 0.6); ctx.fillRect(x + w / 2 - 1, top - 18, 2, 18); }
      x += w + 2 + r() * 6;
    }
    ctx.restore();
    // perspective grid floor in the lower half
    ctx.save();
    ctx.strokeStyle = hexA(th.accent, 0.22); ctx.lineWidth = 1.2;
    for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(253 + i * 14, 560); ctx.lineTo(253 + i * 95, 1080); ctx.stroke(); }
    for (let k = 0; k < 14; k++) { const y = 560 + Math.pow(k / 13, 1.8) * 520; ctx.globalAlpha = 0.25 + (k / 13) * 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(540, y); ctx.stroke(); }
    ctx.restore();
    // neon tubes along the lower walls
    neonLine(ctx, [[20, 600], [20, 760]], th.accent2, 2.5);
    neonLine(ctx, [[486, 600], [486, 760]], th.accent, 2.5);
    title(ctx, 'NEON', 253, 618, 40, th.accent, th.accent2);
    title(ctx, 'CITY', 253, 650, 24, th.accent2, th.accent, 10);
  },
  space(ctx, T) {
    const th = T.theme, r = rng(11);
    const g = ctx.createRadialGradient(250, 420, 40, 250, 520, 700);
    g.addColorStop(0, '#16224a'); g.addColorStop(0.5, '#0a1030'); g.addColorStop(1, '#03040d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 540, 1080);
    // nebulae
    for (const [x, y, rad, c] of [[120, 300, 180, '#5b2bff'], [400, 650, 200, '#00b3ff'], [260, 900, 160, '#ff4fa8'], [380, 200, 130, '#2bffd5']]) {
      const n = ctx.createRadialGradient(x, y, 0, x, y, rad);
      n.addColorStop(0, hexA(c, 0.22)); n.addColorStop(1, hexA(c, 0));
      ctx.fillStyle = n; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 520; i++) {
      const x = r() * 540, y = r() * 1080, s = r();
      ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + s * 0.6})`;
      ctx.fillRect(x, y, s > 0.95 ? 2.2 : s > 0.7 ? 1.5 : 1, s > 0.95 ? 2.2 : s > 0.7 ? 1.5 : 1);
    }
    // orbit lines around the gravity well
    ctx.save();
    ctx.translate(253, 560);
    for (const [rx, ry, a] of [[150, 60, -0.3], [190, 80, 0.25], [120, 40, 0.6]]) {
      ctx.save(); ctx.rotate(a); ctx.setLineDash([6, 8]); ctx.strokeStyle = hexA(th.accent2, 0.35); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    // a far planet and a station in the art
    planet(ctx, 430, 760, 34, '#ff9a3d', '#5b1a00', true);
    planet(ctx, 70, 700, 18, '#9be7ff', '#163a5a', false);
    title(ctx, 'SPACE', 253, 690, 34, th.accent2, th.accent);
    title(ctx, 'EXPLORER', 253, 716, 18, th.accent, th.accent2, 6);
  },
  jungle(ctx, T) {
    const th = T.theme, r = rng(5);
    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, '#0c2416'); g.addColorStop(0.5, '#123a1f'); g.addColorStop(1, '#081a0e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 540, 1080);
    // temple stones in the upper centre
    ctx.save();
    for (let row = 0; row < 16; row++) {
      const y = 120 + row * 26, off = row % 2 ? 0 : 22;
      for (let x = 70 - off; x < 450; x += 44) {
        const shade = 60 + r() * 30;
        ctx.fillStyle = `rgb(${shade + 30}, ${shade + 26}, ${shade})`;
        ctx.globalAlpha = 0.55 - row * 0.02;
        ctx.fillRect(x + 1, y + 1, 42, 24);
      }
    }
    ctx.restore();
    // golden ornament bands
    ctx.save();
    ctx.strokeStyle = hexA('#e8b53a', 0.6); ctx.lineWidth = 3;
    for (const y of [560, 600]) {
      ctx.beginPath();
      for (let x = 30; x <= 476; x += 16) ctx.lineTo(x, y + ((x / 16) % 2 ? -7 : 7));
      ctx.stroke();
    }
    ctx.restore();
    // leaves
    for (let i = 0; i < 70; i++) {
      const x = r() < 0.5 ? r() * 90 : 410 + r() * 110, y = 200 + r() * 860;
      leaf(ctx, x, y, 16 + r() * 26, r() * Math.PI * 2, `hsl(${100 + r() * 50}, ${45 + r() * 30}%, ${16 + r() * 18}%)`);
    }
    for (let i = 0; i < 26; i++) leaf(ctx, 120 + r() * 270, 640 + r() * 400, 12 + r() * 18, r() * Math.PI * 2, `hsl(${100 + r() * 40}, 40%, ${14 + r() * 12}%)`);
    // vines
    ctx.save(); ctx.strokeStyle = 'rgba(70, 120, 50, 0.6)'; ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) { const x0 = 40 + r() * 460; ctx.beginPath(); ctx.moveTo(x0, 80); ctx.bezierCurveTo(x0 + 40, 250, x0 - 50, 380, x0 + 10, 520); ctx.stroke(); }
    ctx.restore();
    title(ctx, 'JUNGLE', 253, 664, 34, '#ffcf4d', '#e86a1a');
    title(ctx, 'TEMPLE', 253, 692, 22, '#e8b53a', '#ffcf4d', 8);
  },
  turbo(ctx, T) {
    const th = T.theme, r = rng(3);
    ctx.fillStyle = '#141416'; ctx.fillRect(0, 0, 540, 1080);
    // asphalt grain
    for (let i = 0; i < 3000; i++) { const v = 20 + r() * 40; ctx.fillStyle = `rgba(${v}, ${v}, ${v + 4}, 0.6)`; ctx.fillRect(r() * 540, r() * 1080, 1.4, 1.4); }
    // race track curve with kerbs
    ctx.save();
    ctx.lineWidth = 70; ctx.strokeStyle = '#26262b';
    ctx.beginPath(); ctx.moveTo(-20, 760); ctx.bezierCurveTo(120, 500, 380, 650, 560, 380); ctx.stroke();
    ctx.lineWidth = 6; ctx.setLineDash([14, 14]); ctx.strokeStyle = '#e8e8e8';
    ctx.beginPath(); ctx.moveTo(-20, 727); ctx.bezierCurveTo(120, 467, 380, 617, 560, 347); ctx.stroke();
    ctx.strokeStyle = th.accent; ctx.lineDashOffset = 14;
    ctx.beginPath(); ctx.moveTo(-20, 727); ctx.bezierCurveTo(120, 467, 380, 617, 560, 347); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.moveTo(-20, 795); ctx.bezierCurveTo(120, 535, 380, 685, 560, 415); ctx.stroke();
    ctx.restore();
    // red and black stripes
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#8a0a12' : '#d4141f'; ctx.beginPath(); ctx.moveTo(-50 + i * 30, 1080); ctx.lineTo(150 + i * 30, 820); ctx.lineTo(170 + i * 30, 820); ctx.lineTo(-30 + i * 30, 1080); ctx.fill(); }
    ctx.restore();
    // checkered band
    ctx.save(); ctx.globalAlpha = 0.6;
    for (let x = 0; x < 540; x += 14) for (let k = 0; k < 2; k++) { ctx.fillStyle = ((x / 14) + k) % 2 ? '#f2f2f2' : '#0a0a0a'; ctx.fillRect(x, 596 + k * 14, 14, 14); }
    ctx.restore();
    // speed lines
    ctx.save(); ctx.strokeStyle = 'rgba(255, 60, 60, 0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 30; i++) { const y = 140 + r() * 380, x = 60 + r() * 380, l = 20 + r() * 60; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + l, y - l * 0.25); ctx.stroke(); }
    ctx.restore();
    title(ctx, 'TURBO', 253, 680, 38, '#ff2b2b', '#ffd23a');
    title(ctx, 'RACING', 253, 706, 20, '#f2f2f2', '#ff2b2b', 8);
  },
};

function neonLine(ctx, pts, color, w) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = hexA(color, 0.18); ctx.lineWidth = w * 5; poly(ctx, pts); ctx.stroke();
  ctx.strokeStyle = hexA(color, 0.45); ctx.lineWidth = w * 2.2; poly(ctx, pts); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.7; poly(ctx, pts); ctx.stroke();
  ctx.restore();
}
function title(ctx, text, x, y, size, c1, c2, spacing = 4) {
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.shadowColor = c2; ctx.shadowBlur = 14;
  ctx.fillStyle = hexA(c1, 0.85);
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.strokeText(text, x, y);
  ctx.restore();
}
function leaf(ctx, x, y, s, a, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.5, -s * 0.35, s, 0); ctx.quadraticCurveTo(s * 0.5, s * 0.35, 0, 0); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s, 0); ctx.stroke();
  ctx.restore();
}
export function planet(ctx, x, y, r, c1, c2, ring) {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  if (ring) { ctx.save(); ctx.strokeStyle = 'rgba(255, 220, 160, 0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * 0.45, -0.3, Math.PI, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (ring) { ctx.save(); ctx.strokeStyle = 'rgba(255, 220, 160, 0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * 0.45, -0.3, 0, Math.PI); ctx.stroke(); ctx.restore(); }
}

// ---------------------------------------------------------------------------------------
// the static playfield below the balls
export function paintBase(ctx, T) {
  const th = T.theme;
  // cabinet around the playfield
  ctx.fillStyle = '#05040a';
  ctx.fillRect(-20, -20, 580, 1120);
  ctx.save();
  cabinetPath(ctx);
  ctx.clip();
  (THEMES[T.id] || THEMES.neon)(ctx, T);
  // shooter lane
  const sl = ctx.createLinearGradient(494, 0, 530, 0);
  sl.addColorStop(0, 'rgba(0,0,0,0.65)'); sl.addColorStop(0.5, 'rgba(20,20,30,0.45)'); sl.addColorStop(1, 'rgba(0,0,0,0.65)');
  ctx.fillStyle = sl; ctx.fillRect(494, 280, 36, 800);
  for (let y = 420; y < 900; y += 70) { ctx.fillStyle = hexA(th.accent2, 0.25); ctx.beginPath(); ctx.moveTo(512, y); ctx.lineTo(521, y + 16); ctx.lineTo(503, y + 16); ctx.closePath(); ctx.fill(); }
  // soft vignette towards the walls
  const vg = ctx.createRadialGradient(253, 560, 200, 253, 560, 700);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, 540, 1080);
  paintInserts(ctx, T);
  paintApron(ctx, T);
  ctx.restore();
  paintFurniture(ctx, T);
}

function paintApron(ctx, T) {
  const th = T.theme;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(12, 1000); ctx.lineTo(150, 1000); ctx.quadraticCurveTo(200, 1012, 210, 1045); ctx.lineTo(296, 1045); ctx.quadraticCurveTo(306, 1012, 356, 1000);
  ctx.lineTo(494, 1000); ctx.lineTo(494, 1080); ctx.lineTo(12, 1080); ctx.closePath();
  const g = ctx.createLinearGradient(0, 1000, 0, 1080);
  g.addColorStop(0, th.apron); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = hexA(th.accent, 0.7); ctx.lineWidth = 2; ctx.stroke();
  ctx.font = `800 11px ${FONT_B}`; ctx.fillStyle = hexA(th.text, 0.6); ctx.textAlign = 'left';
  ctx.fillText('PINBALL ARCADE', 26, 1024);
  ctx.textAlign = 'right'; ctx.fillText(T.title || '', 480, 1024);
  ctx.restore();
}

// unlit inserts: dark coloured glass that lights up when the rules switch it on
function paintInserts(ctx, T) {
  for (const L of T.lamps) insertShape(ctx, L, false, 1);
  for (const r of T.rollovers) if (r.label) {
    ctx.save(); ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = hexA(T.theme.text, 0.55);
    ctx.fillText(r.label, r.x, r.y + 30); ctx.restore();
  }
}

export function insertShape(ctx, L, lit, k = 1) {
  const s = L.size || 9, c = L.color || '#fff';
  ctx.save();
  ctx.translate(L.x, L.y);
  ctx.beginPath();
  switch (L.shape) {
    case 'arrow': {
      ctx.rotate(((L.rot || -90) * Math.PI) / 180);
      ctx.moveTo(s * 1.25, 0); ctx.lineTo(-s * 0.8, s * 0.85); ctx.lineTo(-s * 0.35, 0); ctx.lineTo(-s * 0.8, -s * 0.85); ctx.closePath();
      break;
    }
    case 'dot': ctx.arc(0, 0, s * 0.7, 0, Math.PI * 2); break;
    case 'circle': ctx.arc(0, 0, s, 0, Math.PI * 2); break;
    case 'pill': roundRect(ctx, -s * 1.6, -s * 0.8, s * 3.2, s * 1.6, s * 0.8); break;
    case 'tri': ctx.moveTo(0, -s * 1.1); ctx.lineTo(s, s * 0.7); ctx.lineTo(-s, s * 0.7); ctx.closePath(); break;
    case 'shoot': roundRect(ctx, -44, -9, 88, 18, 9); break;
    case 'rect': ctx.rect(-s, -s * 0.6, s * 2, s * 1.2); break;
    default: ctx.arc(0, 0, s, 0, Math.PI * 2);
  }
  if (lit) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.6);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c); g.addColorStop(1, hexA(c, 0.85));
    ctx.globalAlpha = k;
    ctx.fillStyle = g; ctx.fill();
  } else {
    ctx.fillStyle = hexA(c, 0.2); ctx.fill();
    ctx.strokeStyle = hexA(c, 0.45); ctx.lineWidth = 1; ctx.stroke();
    // a glass highlight
    ctx.globalAlpha = 0.18; ctx.fillStyle = '#fff'; ctx.save(); ctx.clip(); ctx.fillRect(-s * 2, -s * 2, s * 4, s * 1.4); ctx.restore();
  }
  if (L.label) {
    ctx.globalAlpha = lit ? 1 : 0.6;
    if (L.shape === 'arrow') ctx.rotate(-((L.rot || -90) * Math.PI) / 180);
    ctx.font = `800 ${L.shape === 'shoot' ? 10 : Math.round(s * 0.95)}px ${FONT_B}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = lit ? '#1a0a20' : hexA('#ffffff', 0.75);
    ctx.fillText(L.label, 0, L.shape === 'tri' ? 2 : 0.5);
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}

function paintFurniture(ctx, T) {
  const th = T.theme;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // sling plastics and their rubber
  for (const s of T.slings) {
    ctx.save();
    poly(ctx, s.pts, true);
    ctx.fillStyle = th.plastic; ctx.fill();
    ctx.strokeStyle = th.rubber; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.5; ctx.stroke();
    const c = s.pts.reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]);
    ctx.fillStyle = hexA(th.accent, 0.35);
    ctx.beginPath(); ctx.arc(c[0], c[1], 9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    for (const p of s.pts) postAt(ctx, p[0], p[1], 5, th);
  }
  // walls and rails
  for (const w of T.walls) {
    if (w.circle) continue;
    if (w.style === 'outer') continue;
    if (w.style === 'wall') wallStroke(ctx, w.pts, th, 7);
    else railStroke(ctx, w.pts, th);
  }
  // outer walls: wooden side rails with a metal edge
  ctx.save();
  cabinetPath(ctx);
  ctx.strokeStyle = '#2b1f12'; ctx.lineWidth = 14; ctx.stroke();
  ctx.strokeStyle = th.rail; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.7; ctx.stroke();
  ctx.restore();
  wallStroke(ctx, [[494, 1080], [494, 300]], th, 6);
  // posts
  for (const p of T.posts) {
    if (p.toggle) continue;
    if (p.style === 'cap') capAt(ctx, p.x, p.y, p.r, th);
    else postAt(ctx, p.x, p.y, p.r, th);
  }
  // rollovers: wire stars in a slot
  for (const r of T.rollovers) {
    ctx.save(); ctx.translate(r.x, r.y);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRectPath(ctx, -4, -13, 8, 26, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(220, 225, 235, 0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
    ctx.restore();
  }
  // bumper bases (skirts)
  for (const b of T.bumpers) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(b.x + 3, b.y + 5, b.r + 3, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(b.x, b.y, b.r * 0.4, b.x, b.y, b.r + 2);
    g.addColorStop(0, '#2b2b35'); g.addColorStop(1, '#9aa3b8');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // saucers
  for (const s of T.saucers) {
    if (s.hidden) continue;
    saucerHole(ctx, s, th);
  }
  paintFurniture2(ctx, T, th);
}

export function saucerHole(ctx, s, th) {
  {
    ctx.save();
    const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 20);
    g.addColorStop(0, '#000'); g.addColorStop(0.6, '#0b0b10'); g.addColorStop(1, 'rgba(60, 60, 80, 0.9)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = th.rail; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }
}

function paintFurniture2(ctx, T, th) {
  // targets' mounts
  for (const t of T.targets) {
    ctx.save();
    const dx = t.b[0] - t.a[0], dy = t.b[1] - t.a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(t.a[0] - nx * 5, t.a[1] - ny * 5); ctx.lineTo(t.b[0] - nx * 5, t.b[1] - ny * 5); ctx.stroke();
    ctx.restore();
  }
  // spinner brackets
  for (const s of T.spinners) {
    for (const p of [s.a, s.b]) { ctx.fillStyle = '#c9d1e0'; ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, Math.PI * 2); ctx.fill(); }
  }
  // magnets: a coil under the glass
  for (const m of T.magnets) {
    ctx.save();
    for (let i = 4; i > 0; i--) { ctx.strokeStyle = hexA(th.accent2, 0.12 + i * 0.05); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, i * 9, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  // kickback housing
  for (const k of T.kickbacks || []) {
    ctx.save(); ctx.fillStyle = '#20202a'; roundRectPath(ctx, k.hold[0] - 9, k.hold[1] + 14, 18, 30, 4); ctx.fill(); ctx.restore();
  }
}

function roundRectPath(ctx, x, y, w, h, r) { ctx.beginPath(); roundRect(ctx, x, y, w, h, r); }

function railStroke(ctx, pts, th) {
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 6; poly(ctx, pts.map((p) => [p[0] + 1.5, p[1] + 2.5])); ctx.stroke();
  ctx.strokeStyle = '#6e7584'; ctx.lineWidth = 4.5; poly(ctx, pts); ctx.stroke();
  ctx.strokeStyle = th.rail; ctx.lineWidth = 2; poly(ctx, pts); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.7; poly(ctx, pts.map((p) => [p[0] - 0.6, p[1] - 0.6])); ctx.stroke();
  ctx.restore();
}
function wallStroke(ctx, pts, th, w) {
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = w + 3; poly(ctx, pts.map((p) => [p[0] + 2, p[1] + 3])); ctx.stroke();
  ctx.strokeStyle = th.wood; ctx.lineWidth = w; poly(ctx, pts); ctx.stroke();
  ctx.strokeStyle = hexA(th.accent, 0.55); ctx.lineWidth = 1.4; poly(ctx, pts); ctx.stroke();
  ctx.restore();
}
export function postAt(ctx, x, y, r, th) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(x + 1.5, y + 2.5, r + 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = th.rubber; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.5, x, y, r * 0.75);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#7a8090');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function capAt(ctx, x, y, r, th) {
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.5, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, th.accent2); g.addColorStop(1, hexA(th.accent2, 0.6));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------
// the layer above the playfield balls: ramps and their wireforms
export function paintOver(ctx, T) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const r of T.ramps) paintRamp(ctx, r, T.theme);
  for (const p of T.overArt || []) p(ctx, T);
}

function paintRamp(ctx, r, th) {
  const L = r.left, R = r.right, n = r.path.length;
  const wire = r.wireFrom ?? n;
  const col = r.color || th.accent2;
  // shadow on the playfield
  ctx.save();
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#000';
  ctx.beginPath();
  const sh = (p, i) => { const h = rampHAt(r, i); return [p[0] + h * 0.18, p[1] + h * 0.3]; };
  L.slice(0, wire + 1).map(sh).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  R.slice(0, wire + 1).map(sh).reverse().forEach((p) => ctx.lineTo(p[0], p[1]));
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // plastic part
  if (wire > 0) {
    ctx.save();
    ctx.beginPath();
    L.slice(0, wire + 1).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    R.slice(0, wire + 1).reverse().forEach((p) => ctx.lineTo(p[0], p[1]));
    ctx.closePath();
    const g = ctx.createLinearGradient(r.path[0][0], r.path[0][1], r.path[Math.min(wire, n - 1)][0], r.path[Math.min(wire, n - 1)][1]);
    g.addColorStop(0, hexA(col, 0.38)); g.addColorStop(1, hexA(col, 0.22));
    ctx.fillStyle = g; ctx.fill();
    // ribs across the ramp
    ctx.strokeStyle = hexA('#ffffff', 0.12); ctx.lineWidth = 1;
    for (let i = 1; i < wire; i++) { ctx.beginPath(); ctx.moveTo(L[i][0], L[i][1]); ctx.lineTo(R[i][0], R[i][1]); ctx.stroke(); }
    // raised side walls
    for (const side of [L, R]) {
      const pts = side.slice(0, wire + 1);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 5; poly(ctx, pts); ctx.stroke();
      ctx.strokeStyle = hexA(col, 0.95); ctx.lineWidth = 3; poly(ctx, pts); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; poly(ctx, pts); ctx.stroke();
    }
    // entrance flap
    ctx.strokeStyle = 'rgba(230, 236, 255, 0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); ctx.lineTo(R[0][0], R[0][1]); ctx.stroke();
    ctx.restore();
  }
  // wire part: two rails with cross ties
  if (wire < n - 1) {
    ctx.save();
    const inset = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const wl = L.slice(wire).map((p, i) => inset(p, R[wire + i], 0.22));
    const wr = R.slice(wire).map((p, i) => inset(p, L[wire + i], 0.22));
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 4;
    poly(ctx, wl.map((p) => [p[0] + 6, p[1] + 9])); ctx.stroke(); poly(ctx, wr.map((p) => [p[0] + 6, p[1] + 9])); ctx.stroke();
    for (let i = 0; i < wl.length; i++) { ctx.strokeStyle = '#8b93a5'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(wl[i][0], wl[i][1]); ctx.lineTo(wr[i][0], wr[i][1]); ctx.stroke(); }
    for (const pts of [wl, wr]) {
      ctx.strokeStyle = '#59606f'; ctx.lineWidth = 3.4; poly(ctx, pts); ctx.stroke();
      ctx.strokeStyle = '#e9eef8'; ctx.lineWidth = 1.4; poly(ctx, pts); ctx.stroke();
    }
    ctx.restore();
  }
}
function rampHAt(r, i) {
  const f = r.cum ? r.cum[i] / r.len : i / (r.path.length - 1);
  const p = r.profile;
  for (let k = 1; k < p.length; k++) if (f <= p[k][0]) { const t = (f - p[k - 1][0]) / ((p[k][0] - p[k - 1][0]) || 1); return p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t; }
  return p[p.length - 1][1];
}
