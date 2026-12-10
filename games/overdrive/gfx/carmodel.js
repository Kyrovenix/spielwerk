// Procedural car models. The body is a loft of superellipse sections along the length with
// wheel arches; the greenhouse is a second loft. Lights, intakes, vents and trim are patches
// that follow the body surface. Local frame: +z forward, +y up, +x = left side.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, BRANDS } from '../data/cars.js';
import { clamp, lerp, smoothstep } from '../util.js';
import { cv, toTex, liveryTex, carbonTex, tyreTex, discTex, grilleTex, plateTex, emblemTex, flakeNormal, particleTex } from './textures.js';

// ---------- monotone cubic through keys [[x, y], ...] ----------
function mono(keys) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-9) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

// ---------- shape definition ----------
export function shapeOf(car) {
  const a = { ...ARCH[car.arch] };
  // small per-model variation so cars of one archetype differ
  const h = (car.id.split('').reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0) / 4294967296;
  const h2 = ((h * 9301 + 49297) % 1);
  a.L *= 0.97 + h * 0.06; a.W *= 0.98 + h2 * 0.04; a.H *= 0.97 + h2 * 0.05;
  a.cabF += (h - 0.5) * 0.03; a.roofR += (h2 - 0.5) * 0.03;
  a.wing = car.wing || 'none'; a.lights = car.lights || 'slim'; a.tail = car.tail || 'bar';
  a.engine = car.engine || 'v8';
  return a;
}

class Body {
  constructor(a) {
    this.a = a;
    const L = a.L, W = a.W, H = a.H;
    this.zf = L * (0.5 - a.fo); this.zr = this.zf - L * a.wb;
    this.zoff = -(this.zf + this.zr) / 2; // centre the wheelbase on z = 0
    this.R = a.rw * 1.13;
    const deck = a.deckH * H, hood = a.hoodH * H, nose = a.noseH * H, tail = a.tailH * H;
    this.top = mono([[0, tail - 0.1], [0.025, tail - 0.02], [0.06, tail], [a.cabR, deck], [a.cabF, hood], [0.93, nose + 0.06], [0.985, nose], [1, nose - 0.08]]);
    const clr = a.clear;
    this.bot0 = mono([[0, clr + 0.24], [0.08, clr + 0.02], [0.12, clr], [0.9, clr], [0.955, clr + 0.02], [1, clr + 0.16]]);
    this.roof = mono([[a.cabR, deck - 0.01], [a.roofR, H - 0.015], [(a.roofR + a.roofF) / 2, H], [a.roofF, H - 0.015], [a.cabF, hood - 0.01]]);
  }
  z(t) { return (t - 0.5) * this.a.L + this.zoff; }
  // floor height (the wheel openings are cut into the sides in p())
  bot(t) { return Math.min(this.bot0(t), this.top(t) - 0.08); }
  // how far the fenders must rise over the wheels at this t (0 away from the axles)
  hump(t) {
    const z = this.z(t) - this.zoff, top = this.top(t), need = this.a.rw + this.R + 0.05 - top;
    if (need <= 0) return 0;
    let k = 0;
    for (const za of [this.zf, this.zr]) { const d = (z - za) / (this.R * 1.35); k = Math.max(k, Math.exp(-d * d * d * d)); }
    return need * k;
  }
  hw(t) {
    const a = this.a, W = a.W / 2, p = a.mid ? 7 : 6;
    let f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), p)), 1 / p);
    f *= 1 - 0.13 * smoothstep(0.8, 1, t) - 0.05 * smoothstep(0.2, 0, t);
    const z = this.z(t) - this.zoff;
    let bulge = 0;
    for (const za of [this.zf, this.zr]) bulge += 0.045 * Math.exp(-(((z - za) / (this.R * 1.35)) ** 2));
    f += bulge / W;
    if (a.mid) f -= 0.035 * Math.exp(-(((t - 0.5) / 0.1) ** 2));
    return Math.max(0.001, W * f);
  }
  // point on the surface: t along (0 rear .. 1 front), v around (0 bottom centre, .25 left, .5 top, .75 right)
  p(t, v, o = new THREE.Vector3()) {
    const a = this.a;
    const yT = this.top(t), yB = this.bot(t), yc = (yT + yB) / 2, hh = (yT - yB) / 2, w = this.hw(t);
    const ph = v * Math.PI * 2 - Math.PI / 2;
    const c = Math.cos(ph), s = Math.sin(ph);
    const n = a.sq;
    let x = w * spow(c, 2 / n);
    let y = yc + hh * spow(s, 2 / (s > 0 ? 2.3 : 5.5));
    const up = (y - yc) / Math.max(1e-4, hh);
    if (up > 0) x *= 1 - 0.1 * Math.pow(up, 1.6);
    // fender humps: the upper sides rise over the wheels, the hood centre stays low
    if (s > -0.2) {
      const hmp = this.hump(t);
      if (hmp > 0) y += hmp * Math.pow(Math.abs(c), 0.7) * clamp((s + 0.2) / 0.5, 0, 1);
    }
    // wheel openings: vertices on the outer sides move up to the arch line
    const zz = this.z(t) - this.zoff, inner = a.W / 2 - a.tw - 0.08, ax = Math.abs(x);
    if (ax > inner && s < 0.6) {
      for (const za of [this.zf, this.zr]) {
        const dz = zz - za;
        if (Math.abs(dz) >= this.R) continue;
        const archY = a.rw + Math.sqrt(this.R * this.R - dz * dz);
        if (y < archY) { const k = smoothstep(inner, inner + 0.1, ax); y += (archY - y) * k; }
      }
    }
    return o.set(x, y, this.z(t));
  }
  n(t, v, o = new THREE.Vector3()) {
    const e = 0.002, p0 = this.p(t, v), pt = this.p(Math.min(1, t + e), v).sub(this.p(Math.max(0, t - e), v));
    const pv = this.p(t, v + e).sub(this.p(t, v - e));
    o.crossVectors(pv, pt).normalize();
    if (o.dot(new THREE.Vector3(p0.x, p0.y - (this.top(t) + this.bot(t)) / 2, 0)) < 0) o.negate();
    return o;
  }
  // greenhouse: t in [cabR, cabF], u in [0,1] across (0 left base, .5 roof centre, 1 right base)
  g(t, u, o = new THREE.Vector3()) {
    const a = this.a;
    const y0 = this.top(t) - 0.03, yR = Math.max(y0 + 0.001, this.roof(t));
    const ph = u * Math.PI, c = Math.cos(ph), s = Math.sin(ph);
    const k = Math.pow(Math.abs(s), 2 / 2.4);
    const w = this.hw(t) * lerp(0.9, a.cabW, k);
    return o.set(w * spow(c, 2 / 3.2), y0 + (yR - y0) * k, this.z(t));
  }
}

// grid surface from a param function f(i/nu, j/nv) -> Vector3, with uvs
function gridGeo(f, nu, nv, uvf) {
  const pos = [], uv = [], idx = [];
  const v3 = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    f(i / nu, j / nv, v3); pos.push(v3.x, v3.y, v3.z);
    if (uvf) { const q = uvf(i / nu, j / nv); uv.push(q[0], q[1]); } else uv.push(i / nu, j / nv);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = (i + 1) * (nv + 1) + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const fixWinding = (g) => { // flip if normals point inward on average (cheap heuristic: compare with position)
  const p = g.attributes.position, n = g.attributes.normal; let s = 0;
  for (let i = 0; i < p.count; i += 7) s += p.getX(i) * n.getX(i) + (p.getY(i) - 0.5) * n.getY(i);
  if (s < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return g;
};

// a patch that hugs the body, lifted a little along the normal
function patch(B, t0, t1, v0, v1, lift = 0.004, nu = 8, nv = 8, flipU = false) {
  const n = new THREE.Vector3();
  const g = gridGeo((i, j, o) => { const t = lerp(t0, t1, i), v = lerp(v0, v1, j); B.p(t, v, o); B.n(t, v, n); o.addScaledVector(n, lift); }, nu, nv, (i, j) => [flipU ? 1 - j : j, i]);
  return fixWinding(g);
}
function ribbonG(B, t0, t1, u, width, lift = 0.004, n = 16) {
  const nn = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  return gridGeo((i, j, o) => {
    const t = lerp(t0, t1, i), uu = u + (j - 0.5) * width;
    B.g(t, uu, o); B.g(t, uu + 0.01, p0); B.g(Math.min(t + 0.01, B.a.cabF), uu, p1);
    nn.subVectors(p0, o).cross(p1.sub(o)).normalize();
    if (nn.y < -0.2 || (nn.x * o.x < 0 && Math.abs(o.x) > 0.3)) nn.negate();
    o.addScaledVector(nn, lift);
  }, n, 1);
}

// ---------- light graphics (alpha cut-outs on patches) ----------
const lightCache = new Map();
function lightTex(style, rear) {
  const key = style + (rear ? 'R' : 'F');
  if (lightCache.has(key)) return lightCache.get(key);
  const W = 256, H = 128, c = cv(W, H), x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  const glow = (f) => { x.shadowColor = '#fff'; x.shadowBlur = 6; f(); x.shadowBlur = 0; };
  x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineCap = 'round';
  if (style === 'slim') { glow(() => { x.lineWidth = 16; x.beginPath(); x.moveTo(20, 80); x.quadraticCurveTo(120, 40, 236, 50); x.stroke(); }); if (!rear) { x.fillStyle = '#cfe3ff'; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(110 + i * 40, 76, 11, 0, 6.28); x.fill(); } } }
  else if (style === 'round') { glow(() => { x.beginPath(); x.arc(rear ? 90 : 128, 64, 46, 0, 6.28); x.fill(); if (rear) { x.beginPath(); x.arc(190, 64, 40, 0, 6.28); x.fill(); } }); }
  else if (style === 'quad') { glow(() => { for (const cx of [70, 186]) { x.beginPath(); x.arc(cx, 64, 40, 0, 6.28); x.fill(); } }); }
  else if (style === 'split') { glow(() => { x.lineWidth = 12; x.beginPath(); x.moveTo(24, 30); x.lineTo(232, 24); x.stroke(); x.beginPath(); x.arc(90, 86, 26, 0, 6.28); x.arc(160, 86, 26, 0, 6.28); x.fill(); }); }
  else if (style === 'bar') { glow(() => { x.lineWidth = 14; x.beginPath(); x.moveTo(6, 64); x.lineTo(250, 64); x.stroke(); }); }
  else if (style === 'y') { glow(() => { x.lineWidth = 13; x.beginPath(); x.moveTo(20, 40); x.lineTo(130, 64); x.lineTo(236, 28); x.moveTo(130, 64); x.lineTo(190, 108); x.stroke(); }); }
  else if (style === 'c') { glow(() => { x.lineWidth = 15; x.beginPath(); x.arc(150, 64, 44, Math.PI * 0.5, Math.PI * 1.5); x.stroke(); x.beginPath(); x.moveTo(150, 20); x.lineTo(232, 20); x.moveTo(150, 108); x.lineTo(232, 108); x.stroke(); }); }
  const t = toTex(c, { repeat: false });
  lightCache.set(key, t);
  return t;
}

// ---------- shared materials ----------
let shared = null;
function sharedMats() {
  if (shared) return shared;
  const carbon = carbonTex(); carbon.repeat.set(6, 2);
  shared = {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x07090c, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.4 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, metalness: 0.2, roughness: 0.32 }),
    matte: new THREE.MeshStandardMaterial({ color: 0x141416, metalness: 0, roughness: 0.75 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8ebef, metalness: 1, roughness: 0.08 }),
    carbon: new THREE.MeshPhysicalMaterial({ map: carbon, color: 0xffffff, metalness: 0.3, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 }),
    grille: new THREE.MeshStandardMaterial({ map: grilleTex(), color: 0xffffff, metalness: 0.4, roughness: 0.45 }),
    tyre: new THREE.MeshStandardMaterial({ map: tyreTex(), color: 0xffffff, metalness: 0, roughness: 0.86 }),
    disc: new THREE.MeshStandardMaterial({ map: discTex(), color: 0xffffff, metalness: 0.85, roughness: 0.42 }),
    well: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.95, side: THREE.DoubleSide }),
    exhaustIn: new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xff5a1a, emissiveIntensity: 0 }),
    blob: new THREE.MeshBasicMaterial({ map: particleTex('blob'), transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -4 }),
  };
  shared.grille.map.repeat.set(4, 2);
  return shared;
}

export function paintMaterial(paint) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.1 });
  applyPaint(m, paint);
  return m;
}
export function applyPaint(m, paint, doors) {
  m.map = liveryTex({ color: paint.color, accent: paint.accent, design: paint.design, number: paint.number, twoTone: paint.twoTone, accent2: '#ffffff', doors });
  const f = paint.finish;
  m.metalness = f === 'metallic' ? 0.62 : f === 'pearl' ? 0.45 : f === 'chrome' ? 1 : f === 'candy' ? 0.7 : f === 'matte' ? 0.3 : 0.1;
  m.roughness = f === 'matte' ? 0.55 : f === 'chrome' ? 0.06 : f === 'solid' ? 0.42 : 0.3;
  m.clearcoat = f === 'matte' ? 0 : 1;
  m.clearcoatRoughness = 0.03;
  m.iridescence = f === 'pearl' ? 0.85 : f === 'candy' ? 0.35 : 0;
  m.iridescenceIOR = 1.45;
  m.iridescenceThicknessRange = [220, 520];
  m.sheen = f === 'candy' ? 0.4 : 0;
  m.sheenColor = new THREE.Color(paint.color);
  if (f === 'metallic' || f === 'pearl' || f === 'candy') { const fl = flakeNormal(); fl.repeat.set(60, 30); m.normalMap = fl; m.normalScale = new THREE.Vector2(0.06, 0.06); } else m.normalMap = null;
  if (f === 'chrome') m.map = liveryTex({ color: '#d8dde3', accent: paint.accent, design: paint.design, number: paint.number });
  m.needsUpdate = true;
}

// ---------- wheels ----------
const wheelGeoCache = new Map();
function rimShape(style, R) {
  const s = new THREE.Shape();
  s.absarc(0, 0, R, 0, Math.PI * 2, false);
  const r1 = R * 0.86, r0 = R * 0.34;
  const add = (pts) => { const p = new THREE.Path(); p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); s.holes.push(p); };
  const gap = (a0, a1, tw = 0, ri = r0, ro = r1) => {
    const pts = [], n = 10;
    for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n) + tw; pts.push([Math.cos(a) * ro, Math.sin(a) * ro]); }
    for (let i = n; i >= 0; i--) { const a = lerp(a0, a1, i / n); pts.push([Math.cos(a) * ri, Math.sin(a) * ri]); }
    add(pts);
  };
  const TAU = Math.PI * 2;
  if (style === 0) { for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; gap(b + 0.16, b + 1.1); gap(b + 1.19, b + 1.22 - 0.0 + 0.0001 + 0.02); } }
  else if (style === 1) { for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; gap(b + 0.2, b + 0.62, 0, r0, r1); gap(b + 0.72, b + 1.06, 0, R * 0.55, r1); } }
  else if (style === 2) { for (let k = 0; k < 6; k++) { const b = k / 6 * TAU; gap(b + 0.12, b + 0.93, 0, R * 0.42, r1); } }
  else if (style === 3) { for (let k = 0; k < 6; k++) { const b = k / 6 * TAU; gap(b + 0.32, b + 0.86, 0, R * 0.4, R * 0.72); } }
  else if (style === 4) { for (let k = 0; k < 10; k++) { const b = k / 10 * TAU; gap(b + 0.08, b + 0.5, 0.35, r0, r1); } }
  else if (style === 5) { for (let k = 0; k < 10; k++) { const b = k / 10 * TAU; gap(b + 0.1, b + 0.5, 0, r0, r1); } }
  else if (style === 6) { for (let k = 0; k < 8; k++) { const b = k / 8 * TAU; gap(b + 0.1, b + 0.36, 0, r0, R * 0.6); gap(b + 0.44, b + 0.7, 0, R * 0.6, r1); } }
  else { for (let k = 0; k < 12; k++) { const b = k / 12 * TAU; gap(b + 0.07, b + 0.43, 0.08, R * 0.4, r1); } }
  return s;
}
function wheelGeos(rw, tw, style, detail) {
  const key = `${rw.toFixed(3)}:${tw.toFixed(3)}:${style}:${detail}`;
  if (wheelGeoCache.has(key)) return wheelGeoCache.get(key);
  const seg = detail === 'ultra' ? 64 : detail === 'high' ? 48 : 32;
  const rr = rw * 0.74; // rim radius
  // tyre profile (radius, axial) from inner to outer sidewall
  const prof = [];
  const hw = tw / 2;
  const P = [[rr * 0.98, -hw * 0.9], [rr * 1.02, -hw], [rw * 0.93, -hw * 1.02], [rw * 0.985, -hw * 0.9], [rw, -hw * 0.55], [rw, 0], [rw, hw * 0.55], [rw * 0.985, hw * 0.9], [rw * 0.93, hw * 1.02], [rr * 1.02, hw], [rr * 0.98, hw * 0.9]];
  for (const [r, y] of P) prof.push(new THREE.Vector2(r, y));
  const tyre = new THREE.LatheGeometry(prof, seg).rotateZ(-Math.PI / 2);
  // rim face
  const face = new THREE.ExtrudeGeometry(rimShape(style, rr * 0.97), { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2, curveSegments: seg / 2 });
  face.rotateY(Math.PI / 2); face.translate(hw * 0.55, 0, 0);
  const barrel = new THREE.CylinderGeometry(rr * 0.97, rr * 0.97, tw * 0.95, seg, 1, true).rotateZ(Math.PI / 2);
  const lip = new THREE.TorusGeometry(rr * 0.975, 0.012, 6, seg).rotateY(Math.PI / 2).translate(hw * 0.62, 0, 0);
  const cap = new THREE.CylinderGeometry(rr * 0.2, rr * 0.22, 0.03, 20).rotateZ(Math.PI / 2).translate(hw * 0.62 + 0.03, 0, 0);
  const rim = mergeGeometries([face, barrel.toNonIndexed(), lip.toNonIndexed(), cap.toNonIndexed()].map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { g.deleteAttribute('uv'); return g; }));
  const disc = new THREE.CylinderGeometry(rr * 0.82, rr * 0.82, 0.03, seg).rotateZ(Math.PI / 2).translate(-0.02, 0, 0);
  const capF = new THREE.CircleGeometry(rr * 0.2, 20).rotateY(Math.PI / 2).translate(hw * 0.62 + 0.046, 0, 0);
  const caliper = new THREE.BoxGeometry(0.07, rr * 0.36, rr * 0.62).translate(0.03, rr * 0.58, -rr * 0.3);
  const out = { tyre, rim, disc, capF, caliper, rr };
  wheelGeoCache.set(key, out);
  return out;
}

// ---------- the car ----------
const geoCache = new Map();
export function buildCar(car, paint, opts = {}) {
  const detail = opts.detail || 'high';
  const a = shapeOf(car);
  const B = new Body(a);
  const key = car.id + ':' + detail;
  let G = geoCache.get(key);
  if (!G) { G = bodyGeometry(B, a, detail); geoCache.set(key, G); }
  const M = sharedMats();
  const root = new THREE.Group();
  root.name = car.id;
  const body = new THREE.Group(); // tilts with the suspension
  root.add(body);
  const paintMat = paintMaterial(paint);
  applyPaint(paintMat, paint, G.doors);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x111111, map: lightTex(a.lights, false), alphaTest: 0.4, transparent: false, emissive: 0xeaf2ff, emissiveMap: lightTex(a.lights, false), emissiveIntensity: 2.2, roughness: 0.2, metalness: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x220000, map: lightTex(a.tail, true), alphaTest: 0.4, emissive: 0xff1010, emissiveMap: lightTex(a.tail, true), emissiveIntensity: 1.6, roughness: 0.25 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0c0d10, metalness: 0.4, roughness: 0.08, clearcoat: 1, envMapIntensity: 1.4 });
  const add = (geo, mat, shadow = true) => { if (!geo) return null; const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = false; body.add(m); return m; };
  add(G.body, paintMat);
  add(G.roof, paintMat);
  add(G.glass, M.glass);
  add(G.trim, M.trim);
  add(G.carbon, M.carbon);
  add(G.grille, M.grille, false);
  add(G.chrome, M.chrome);
  add(G.lens, lensMat, false);
  add(G.well, M.well, false);
  add(G.matte, M.matte);
  const head = add(G.head, headMat, false), tail = add(G.tail, tailMat, false);
  if (G.exhaustIn) add(G.exhaustIn, M.exhaustIn, false);
  if (G.emblem) {
    const em = new THREE.MeshStandardMaterial({ map: emblemTex(BRANDS[car.brand].letter, BRANDS[car.brand].color), metalness: 0.6, roughness: 0.25, transparent: true, alphaTest: 0.5 });
    add(G.emblem, em, false);
  }
  if (G.plate) add(G.plate, new THREE.MeshStandardMaterial({ map: plateTex(opts.plate || 'OX ' + (100 + (car.id.length * 37) % 900)), roughness: 0.4 }), false);
  // wheels
  const W = wheelGeos(a.rw, a.tw, paint.rim ?? car.rim ?? 0, detail);
  const rimMat = new THREE.MeshStandardMaterial({ color: paint.rimColor || '#c8ccd2', metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
  const calMat = new THREE.MeshStandardMaterial({ color: paint.caliper || '#c8102e', metalness: 0.3, roughness: 0.32 });
  const capMat = new THREE.MeshStandardMaterial({ map: emblemTex(BRANDS[car.brand].letter, BRANDS[car.brand].color), metalness: 0.5, roughness: 0.3 });
  const wheels = [];
  const track = B.hw((B.zf - B.zoff) / a.L + 0.5) - a.tw * 0.5 + 0.02;
  for (const [zA, front] of [[B.zf + B.zoff, true], [B.zr + B.zoff, false]]) {
    for (const side of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * (a.W / 2 - a.tw / 2 + 0.015), a.rw, zA);
      const orient = new THREE.Group(); if (side < 0) orient.rotation.y = Math.PI; pivot.add(orient);
      const spin = new THREE.Group(); orient.add(spin);
      const ty = new THREE.Mesh(W.tyre, M.tyre); ty.castShadow = true; spin.add(ty);
      const rm = new THREE.Mesh(W.rim, rimMat); rm.castShadow = true; spin.add(rm);
      const ds = new THREE.Mesh(W.disc, M.disc); spin.add(ds);
      const cp = new THREE.Mesh(W.capF, capMat); spin.add(cp);
      const cal = new THREE.Mesh(W.caliper, calMat); orient.add(cal);
      root.add(pivot);
      wheels.push({ pivot, spin, front, side, r: a.rw });
    }
  }
  // contact shadow
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(a.W * 1.35, a.L * 1.18).rotateX(-Math.PI / 2), M.blob);
  blob.renderOrder = 1; blob.position.y = 0.03;
  root.add(blob);
  // optional underglow
  let glow = null;
  if (paint.glow) {
    glow = new THREE.Mesh(new THREE.PlaneGeometry(a.W * 1.9, a.L * 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: particleTex('pool'), color: paint.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
    glow.position.y = 0.04; root.add(glow);
  }
  root.userData = {
    car, a, wheels, body, blob, glow, paintMat, headMat, tailMat, rimMat, calMat,
    exhausts: G.exhausts, dims: { L: a.L, W: a.W, H: a.H, rw: a.rw, zf: B.zf + B.zoff, zr: B.zr + B.zoff, track },
    lightPos: G.lightPos, roofY: a.H, ev: a.engine === 'ev',
  };
  return root;
}

export function setCarPaint(root, paint) {
  const u = root.userData;
  applyPaint(u.paintMat, paint, null);
  u.rimMat.color.set(paint.rimColor || '#c8ccd2');
  u.calMat.color.set(paint.caliper || '#c8102e');
}

export function disposeCar(root) {
  const u = root.userData;
  for (const m of [u.paintMat, u.headMat, u.tailMat, u.rimMat, u.calMat]) m?.dispose();
  root.traverse((o) => { if (o.isMesh && o.material && !Object.values(sharedMats()).includes(o.material) && o.material.map?.isCanvasTexture !== undefined) {} });
}

function bodyGeometry(B, a, detail) {
  const nv = detail === 'ultra' ? 64 : detail === 'high' ? 48 : 36;
  // t samples: dense at the ends and around the wheel arches
  const ts = new Set();
  const nBase = detail === 'ultra' ? 110 : detail === 'high' ? 84 : 60;
  for (let i = 0; i <= nBase; i++) ts.add(+(i / nBase).toFixed(5));
  for (let i = 0; i <= 10; i++) { ts.add(+(i / 10 * 0.05).toFixed(5)); ts.add(+(1 - i / 10 * 0.05).toFixed(5)); }
  for (const za of [B.zf, B.zr]) {
    const tc = (za) / a.L + 0.5, dt = B.R / a.L;
    for (let i = 0; i <= 24; i++) ts.add(+clamp(tc - dt * 1.05 + (2.1 * dt) * i / 24, 0, 1).toFixed(5));
  }
  const tl = [...ts].sort((x, y) => x - y);
  // body loft
  const pos = [], uv = [], idx = [];
  const v3 = new THREE.Vector3();
  for (let i = 0; i < tl.length; i++) for (let j = 0; j <= nv; j++) { B.p(tl[i], j / nv, v3); pos.push(v3.x, v3.y, v3.z); uv.push(tl[i], j / nv); }
  for (let i = 0; i < tl.length - 1; i++) for (let j = 0; j < nv; j++) {
    const p0 = i * (nv + 1) + j, p1 = (i + 1) * (nv + 1) + j;
    idx.push(p0, p0 + 1, p1, p1, p0 + 1, p1 + 1);
  }
  let body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  body.setIndex(idx); body.computeVertexNormals();
  body = fixWinding(body);
  // greenhouse: glass everywhere except the roof panel
  const gn = detail === 'ultra' ? 40 : 28, gu = detail === 'ultra' ? 28 : 20;
  const gpos = [], guv = [], gidxGlass = [], gidxRoof = [];
  const tg = (i) => lerp(a.cabR, a.cabF, i / gn);
  for (let i = 0; i <= gn; i++) for (let j = 0; j <= gu; j++) { B.g(tg(i), j / gu, v3); gpos.push(v3.x, v3.y, v3.z); guv.push(tg(i), 0.35 + 0.3 * j / gu); }
  for (let i = 0; i < gn; i++) for (let j = 0; j < gu; j++) {
    const p0 = i * (gu + 1) + j, p1 = (i + 1) * (gu + 1) + j;
    const tm = tg(i + 0.5), um = (j + 0.5) / gu;
    const roofish = tm > a.roofR + 0.01 && tm < a.roofF - 0.01 && um > 0.24 && um < 0.76;
    (roofish ? gidxRoof : gidxGlass).push(p0, p1, p0 + 1, p1, p1 + 1, p0 + 1);
  }
  const mk = (ix) => { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(guv, 2)); g.setIndex(ix); g.computeVertexNormals(); return fixWinding(g); };
  const glass = mk(gidxGlass), roof = mk(gidxRoof);
  // pillars and window trim (black ribbons on the greenhouse)
  const trims = [];
  trims.push(ribbonG(B, a.cabR, a.cabF, 0.24, 0.035, 0.006, 24), ribbonG(B, a.cabR, a.cabF, 0.76, 0.035, 0.006, 24));
  trims.push(ribbonG(B, a.cabR + 0.004, a.cabF - 0.004, 0.015, 0.03, 0.006, 24), ribbonG(B, a.cabR + 0.004, a.cabF - 0.004, 0.985, 0.03, 0.006, 24));
  // B-pillar
  const tb = (a.roofR + a.roofF) / 2 - 0.02;
  for (const side of [0, 1]) trims.push(gridGeo((i, j, o) => { const u = side ? lerp(0.76, 0.99, i) : lerp(0.01, 0.24, i); const t = tb + (j - 0.5) * 0.018; B.g(t, u, o); o.x *= 1.004; o.y += 0.002; }, 6, 1));
  // body details
  const head = [], tail = [], grille = [], carbonG = [], lens = [], matte = [], chrome = [], exhaustIn = [], well = [];
  const L = a.lights, T = a.tail;
  if (L === 'bar') head.push(patch(B, 0.972, 0.99, 0.31, 0.69, 0.005, 6, 24));
  else { head.push(patch(B, 0.945, 0.99, 0.29, 0.43, 0.005, 8, 10), patch(B, 0.945, 0.99, 0.71, 0.57, 0.005, 8, 10)); lens.push(patch(B, 0.94, 0.993, 0.285, 0.435, 0.003, 8, 10), patch(B, 0.94, 0.993, 0.715, 0.565, 0.003, 8, 10)); }
  if (T === 'bar') { tail.push(patch(B, 0.008, 0.03, 0.31, 0.69, 0.005, 4, 24)); lens.push(patch(B, 0.004, 0.034, 0.3, 0.7, 0.003, 4, 24)); }
  else { tail.push(patch(B, 0.008, 0.045, 0.3, 0.43, 0.005, 6, 10, true), patch(B, 0.008, 0.045, 0.7, 0.57, 0.005, 6, 10, true)); lens.push(patch(B, 0.004, 0.05, 0.295, 0.435, 0.003, 6, 10), patch(B, 0.004, 0.05, 0.705, 0.565, 0.003, 6, 10)); }
  // front intakes: centre and corners
  grille.push(patch(B, 0.975, 1.0, 0.93, 1.07, 0.004, 4, 14));
  grille.push(patch(B, 0.95, 0.995, 0.12, 0.22, 0.004, 6, 8), patch(B, 0.95, 0.995, 0.88, 0.78, 0.004, 6, 8));
  // splitter and side skirts in carbon
  carbonG.push(patch(B, 0.97, 1.0, 0.95, 1.05, 0.012, 3, 10));
  carbonG.push(patch(B, 0.2, 0.8, 0.105, 0.135, 0.008, 24, 2), patch(B, 0.2, 0.8, 0.895, 0.865, 0.008, 24, 2));
  // rear diffuser
  carbonG.push(patch(B, 0.0, 0.07, 0.9, 1.1, 0.008, 6, 14));
  if (a.intakes) { grille.push(patch(B, 0.34, 0.45, 0.17, 0.3, 0.004, 8, 8), patch(B, 0.34, 0.45, 0.83, 0.7, 0.004, 8, 8)); grille.push(patch(B, 0.84, 0.9, 0.44, 0.48, 0.004, 4, 4), patch(B, 0.84, 0.9, 0.56, 0.52, 0.004, 4, 4)); }
  if (a.mid) grille.push(patch(B, 0.12, a.cabR - 0.02, 0.45, 0.55, 0.004, 6, 6)); // engine cover vents
  // wheel wells: dark half shells behind every wheel so the openings look deep
  for (const za of [B.zf, B.zr]) for (const sx of [1, -1]) {
    const g = new THREE.CylinderGeometry(B.R * 0.99, B.R * 0.99, a.tw + 0.14, 24, 1, true, -Math.PI / 2, Math.PI);
    g.rotateZ(Math.PI / 2); g.rotateX(Math.PI);
    g.translate(sx * (a.W / 2 - a.tw / 2 - 0.02), a.rw, za + B.zoff);
    well.push(g);
  }
  // underfloor
  { const g = new THREE.BoxGeometry(a.W * 0.84, 0.06, a.L * 0.7); g.translate(0, a.clear + 0.05, 0); well.push(g); }
  // exhausts
  const exhausts = [];
  const eng = a.engine;
  if (eng !== 'ev') {
    const tE = 0.01, yE = B.bot(0.04) + 0.09;
    const xs = a.arch === 'muscle' || eng === 'v8' && !a.mid ? [0.62, -0.62] : a.mid ? [0.12, -0.12] : [0.5, -0.5];
    const dual = eng === 'v8' || eng === 'v12' || eng === 'w16';
    for (const xf of xs) for (const off of dual && a.mid ? [0] : dual ? [-0.09, 0.09] : [0]) {
      const x = xf * a.W / 2 + off, z = B.z(tE) - 0.04;
      const r = a.mid ? 0.055 : 0.045;
      const c = new THREE.CylinderGeometry(r, r, 0.2, 20, 1, true).rotateX(Math.PI / 2).translate(x, yE, z + 0.05); chrome.push(c.toNonIndexed());
      const inner = new THREE.CircleGeometry(r * 0.88, 18).rotateY(Math.PI).translate(x, yE, z - 0.04); exhaustIn.push(inner);
      exhausts.push(new THREE.Vector3(x, yE, z - 0.05));
    }
  }
  // spoilers
  const deckY = B.top(0.06);
  if (a.wing === 'wing' || a.wing === 'big') {
    const big = a.wing === 'big';
    const chord = big ? 0.42 : 0.32, span = a.W * (big ? 0.92 : 0.8), hgt = big ? 0.32 : 0.2;
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(chord * 0.2, 0.06, chord * 0.7, 0.05, chord, 0.012); sh.lineTo(chord, -0.005); sh.bezierCurveTo(chord * 0.6, 0.012, chord * 0.2, -0.01, 0, 0);
    const wingG = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, curveSegments: 12 });
    wingG.rotateY(-Math.PI / 2).translate(span / 2, 0, 0); // span along x, chord along -z
    wingG.rotateX(-0.12);
    const zw = B.z(0.075);
    wingG.translate(0, deckY + hgt, zw + chord * 0.5);
    carbonG.push(wingG.toNonIndexed());
    for (const sx of [-1, 1]) {
      const pyl = new THREE.BoxGeometry(0.025, hgt, 0.16).translate(sx * span * 0.3, deckY + hgt / 2, zw); matte.push(pyl.toNonIndexed());
      const ep = new THREE.BoxGeometry(0.012, 0.16, chord * 1.15).translate(sx * span / 2, deckY + hgt + 0.03, zw - chord * 0.05); carbonG.push(ep.toNonIndexed());
    }
  } else if (a.wing === 'duck' || a.wing === 'lip') {
    const h = a.wing === 'duck' ? 0.07 : 0.035;
    carbonG.push(gridGeo((i, j, o) => { const v = lerp(0.36, 0.64, i); B.p(0.03 + j * 0.02, v, o); o.y += h * (1 - j) + 0.005; o.z -= 0.03 * (1 - j); }, 16, 1));
  }
  if (a.scoop) { const g = new THREE.BoxGeometry(0.42, 0.07, 0.6); g.translate(0, B.top(0.82) + 0.02, B.z(0.82)); matte.push(g.toNonIndexed()); }
  if (a.fin) { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(B.z(a.roofR) - B.z(0.04), 0); sh.lineTo(0, 0.22); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }); g.rotateY(-Math.PI / 2).translate(0.006, deckY - 0.02, B.z(0.04)); carbonG.push(g.toNonIndexed()); }
  if (a.hatch) { const g = new THREE.BoxGeometry(a.W * 0.66, 0.02, 0.22); g.translate(0, B.roof(a.roofR + 0.01) + 0.02, B.z(a.roofR - 0.02)); carbonG.push(g.toNonIndexed()); }
  // mirrors
  for (const sx of [1, -1]) {
    const t = a.cabF - 0.025, p = B.g(t, sx > 0 ? 0.04 : 0.96);
    const m = new THREE.SphereGeometry(0.075, 12, 8); m.scale(1.2, 0.75, 0.9); m.translate(p.x + sx * 0.14, p.y + 0.05, p.z - 0.02); trimsPush(trims, m);
    const st = new THREE.BoxGeometry(0.12, 0.025, 0.04).translate(p.x + sx * 0.07, p.y + 0.03, p.z - 0.02); trimsPush(trims, st);
  }
  // door seams (u positions handed to the livery)
  const doors = { f: a.cabF - 0.02, r: a.mid ? a.cabR + 0.06 : a.roofR + 0.02 };
  // emblem + plate
  const emblem = new THREE.CircleGeometry(0.045, 20); emblem.translate(0, B.top(0.985) - 0.08, B.z(1) - 0.0); emblem.rotateX(0);
  const em = emblem.translate(0, 0, 0.012);
  const pT = B.p(0.004, 0.0);
  const plate = new THREE.PlaneGeometry(0.42, 0.095).rotateY(Math.PI).translate(0, B.bot(0.03) + 0.2, B.z(0) - 0.012);
  // light positions for flares (head, tail) in local coords
  const lp = (t, v) => B.p(t, v).clone();
  const lightPos = { head: [lp(0.975, 0.36), lp(0.975, 0.64)], tail: [lp(0.02, 0.36), lp(0.02, 0.64)] };
  const M = (arr) => (arr.length ? mergeGeometries(arr.map((g) => { let q = g.index ? g.toNonIndexed() : g; if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); if (!q.attributes.normal) q.computeVertexNormals(); return q; })) : null);
  return {
    body, glass, roof, doors,
    trim: M(trims), carbon: M(carbonG), grille: M(grille), head: M(head), tail: M(tail), lens: M(lens), matte: M(matte), chrome: M(chrome),
    exhaustIn: M(exhaustIn), well: M(well), emblem: em, plate, exhausts, lightPos,
  };
}
function trimsPush(arr, g) { arr.push(g.index ? g.toNonIndexed() : g); }

// ---------- police light bar ----------
export function addLightBar(root) {
  const u = root.userData;
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.22), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }));
  g.add(base);
  const mA = new THREE.MeshStandardMaterial({ color: 0x0a1a66, emissive: 0x2a5bff, emissiveIntensity: 0 });
  const mB = new THREE.MeshStandardMaterial({ color: 0x0a1a66, emissive: 0x2a5bff, emissiveIntensity: 0 });
  const lA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.2), mA); lA.position.set(0.24, 0.04, 0); g.add(lA);
  const lB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.2), mB); lB.position.set(-0.24, 0.04, 0); g.add(lB);
  g.position.set(0, u.roofY + 0.04, -0.15);
  u.body.add(g);
  u.siren = { mA, mB };
}

// ---------- simple traffic vehicles ----------
const TRAFFIC = {
  sedan: { L: 4.6, W: 1.82, H: 1.45, wb: 0.6, fo: 0.2, rw: 0.32, tw: 0.22, noseH: 0.46, hoodH: 0.58, deckH: 0.6, tailH: 0.58, cabF: 0.66, cabR: 0.24, roofF: 0.54, roofR: 0.34, cabW: 0.82, sq: 3.8, clear: 0.15, mid: false },
  hatch: { L: 4.0, W: 1.75, H: 1.48, wb: 0.62, fo: 0.18, rw: 0.31, tw: 0.21, noseH: 0.44, hoodH: 0.56, deckH: 0.62, tailH: 0.6, cabF: 0.68, cabR: 0.06, roofF: 0.56, roofR: 0.1, cabW: 0.84, sq: 4, clear: 0.15, mid: false, hatch: true },
  van: { L: 5.2, W: 2.0, H: 2.2, wb: 0.62, fo: 0.14, rw: 0.36, tw: 0.24, noseH: 0.38, hoodH: 0.46, deckH: 0.5, tailH: 0.5, cabF: 0.88, cabR: 0.02, roofF: 0.8, roofR: 0.03, cabW: 0.94, sq: 6, clear: 0.2, mid: false },
  suv: { L: 4.8, W: 1.95, H: 1.75, wb: 0.6, fo: 0.18, rw: 0.38, tw: 0.26, noseH: 0.48, hoodH: 0.56, deckH: 0.6, tailH: 0.6, cabF: 0.68, cabR: 0.06, roofF: 0.58, roofR: 0.1, cabW: 0.88, sq: 4.8, clear: 0.24, mid: false },
};
export const TRAFFIC_KINDS = Object.keys(TRAFFIC);
export function buildTraffic(kind, color) {
  const car = { id: 'traffic-' + kind, arch: 'sport', brand: 'lumen', wing: 'none', lights: 'split', tail: 'split', engine: 'v6t' };
  const a = { ...TRAFFIC[kind], wing: 'none', lights: kind === 'van' ? 'round' : 'split', tail: 'split', engine: 'v6t', arch: 'traffic' };
  const B = new Body(a);
  const key = 'traffic:' + kind;
  let G = geoCache.get(key);
  if (!G) { G = bodyGeometry(B, a, 'medium'); geoCache.set(key, G); }
  const M = sharedMats();
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.4, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.08 });
  const head = new THREE.MeshStandardMaterial({ color: 0x111111, map: lightTex(a.lights, false), alphaTest: 0.4, emissive: 0xfff4e0, emissiveMap: lightTex(a.lights, false), emissiveIntensity: 1.5 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x220000, map: lightTex('split', true), alphaTest: 0.4, emissive: 0xff1010, emissiveMap: lightTex('split', true), emissiveIntensity: 1.2 });
  for (const [g, m] of [[G.body, paint], [G.roof, paint], [G.glass, M.glass], [G.trim, M.trim], [G.grille, M.grille], [G.head, head], [G.tail, tail], [G.well, M.well], [G.carbon, M.trim], [G.matte, M.matte], [G.chrome, M.chrome]]) {
    if (!g) continue; const me = new THREE.Mesh(g, m); me.castShadow = true; body.add(me);
  }
  const W = wheelGeos(a.rw, a.tw, 2, 'medium');
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.35 });
  const wheels = [];
  for (const [zA, front] of [[B.zf + B.zoff, true], [B.zr + B.zoff, false]]) for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * (a.W / 2 - a.tw / 2), a.rw, zA);
    const orient = new THREE.Group(); if (side < 0) orient.rotation.y = Math.PI; pivot.add(orient);
    const spin = new THREE.Group(); orient.add(spin);
    spin.add(new THREE.Mesh(W.tyre, M.tyre), new THREE.Mesh(W.rim, rimMat));
    root.add(pivot); wheels.push({ pivot, spin, front, side, r: a.rw });
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(a.W * 1.35, a.L * 1.15).rotateX(-Math.PI / 2), M.blob); blob.position.y = 0.03; root.add(blob);
  root.userData = { a, wheels, body, blob, paintMat: paint, headMat: head, tailMat: tail, dims: { L: a.L, W: a.W, H: a.H, rw: a.rw }, exhausts: [], lightPos: { head: [], tail: [] }, traffic: true };
  return root;
}
