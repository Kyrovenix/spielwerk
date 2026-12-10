// Buildings and scenery as batched geometry: every prop adds transformed pieces to a Batch,
// grouped by material key; a batch becomes a handful of meshes per track chunk.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cv, toTex, facade, roofTex, adTex, neonTex, AD_COUNT, NEON_COUNT, particleTex } from './textures.js';
import { noise2 } from '../util.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const _c = new THREE.Color();

export function colorize(g, hex, vary = 0, rnd = null) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  _c.set(hex);
  if (vary && rnd) { const k = 1 + (rnd() - 0.5) * vary; _c.multiplyScalar(k); }
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function prep(g) {
  let q = g.index ? g.toNonIndexed() : g;
  if (!q.attributes.normal) q.computeVertexNormals();
  if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
  if (!q.attributes.color) colorize(q, 0xffffff);
  for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) q.deleteAttribute(k);
  return q;
}
export const mat4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
};

export class Batch {
  constructor() { this.parts = new Map(); this.lights = []; this.shadow = new Set(); }
  add(key, geo, m) { const g = prep(geo); if (m) g.applyMatrix4(m); let a = this.parts.get(key); if (!a) this.parts.set(key, (a = [])); a.push(g); }
  build(mats, group, { castShadow = true, layer1 = true } = {}) {
    for (const [key, list] of this.parts) {
      if (!list.length) continue;
      const geo = mergeGeometries(list);
      for (const g of list) g.dispose();
      const mat = mats.get(key);
      if (!mat) continue;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow && !/^(emit|pool|neon|glow|leafx)/.test(key);
      mesh.receiveShadow = !/^(emit|pool|neon|glow)/.test(key);
      if (layer1 && !/^(pool)/.test(key)) mesh.layers.enable(1);
      group.add(mesh);
    }
    this.parts.clear();
  }
}

// ---------- materials used by props (created per world) ----------
let leafTexCache = null;
function leafTex() {
  if (leafTexCache) return leafTexCache;
  const c = cv(256, 64), x = c.getContext('2d');
  x.clearRect(0, 0, 256, 64);
  x.strokeStyle = '#ffffff'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(0, 32); x.lineTo(256, 32); x.stroke();
  for (let i = 4; i < 250; i += 7) {
    const len = 30 * Math.sin(Math.PI * i / 256) + 4;
    x.lineWidth = 3.5; x.beginPath(); x.moveTo(i, 32); x.lineTo(i + 10, 32 - len); x.moveTo(i, 32); x.lineTo(i + 10, 32 + len); x.stroke();
  }
  leafTexCache = toTex(c, { repeat: false });
  return leafTexCache;
}
let foliageTexCache = null;
function foliageTex() {
  if (foliageTexCache) return foliageTexCache;
  const c = cv(256, 256), x = c.getContext('2d');
  x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) { const v = 90 + Math.random() * 165; x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 5, 2 + Math.random() * 3, Math.random() * 3, 0, 6.28); x.fill(); }
  foliageTexCache = toTex(c);
  return foliageTexCache;
}

export function propMaterials(env, night) {
  const M = new Map();
  M.set('std', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }));
  M.set('foliage', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: foliageTex() }));
  M.set('metal', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75 }));
  M.set('leaf', new THREE.MeshStandardMaterial({ vertexColors: true, map: leafTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }));
  M.set('emit', new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(night ? 2.2 : 1.1, night ? 2.2 : 1.1, night ? 2.2 : 1.1) }));
  M.set('glass', new THREE.MeshStandardMaterial({ color: 0x1b2a36, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.4 }));
  M.set('roof', new THREE.MeshStandardMaterial({ map: roofTex(), vertexColors: true, roughness: 0.92 }));
  M.set('pool', new THREE.MeshBasicMaterial({ map: particleTex('pool'), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, opacity: night ? 0.55 : 0 }));
  M.set('glow', new THREE.MeshBasicMaterial({ map: particleTex('glow'), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: night ? 0.5 : 0.0 }));
  for (const st of ['glass', 'office', 'neon', 'brick', 'villa', 'industrial', 'chalet', 'stone', 'hut']) {
    const f = facade(st);
    M.set('facade:' + st, new THREE.MeshStandardMaterial({ map: f.map, roughnessMap: f.rough, vertexColors: true, roughness: 1, metalness: st === 'glass' ? 0.6 : 0.05, emissive: 0xffffff, emissiveMap: f.emissive, emissiveIntensity: night ? 0.95 : 0, envMapIntensity: st === 'glass' ? 1.5 : 1 }));
  }
  for (let i = 0; i < AD_COUNT; i++) M.set('ad:' + i, new THREE.MeshStandardMaterial({ map: adTex(i), roughness: 0.5, emissive: 0xffffff, emissiveMap: adTex(i), emissiveIntensity: night ? 0.9 : 0.05 }));
  for (let i = 0; i < NEON_COUNT; i++) M.set('neon:' + i, new THREE.MeshBasicMaterial({ map: neonTex(i), color: new THREE.Color(night ? 2.6 : 1.3, night ? 2.6 : 1.3, night ? 2.6 : 1.3) }));
  return M;
}

// ---------- primitives ----------
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);

// facade box: uv in metres / tile size (16 m wide, 14 m high per tile)
export function facadeBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const u = uv.getX(i), v = uv.getY(i);
    if (ny > 0.5) uv.setXY(i, u * w / 16, v * d / 16);
    else uv.setXY(i, u * (nx > 0.5 ? d : w) / 16, v * h / 14);
  }
  return g;
}

export const P = {
  palm(b, m, r) {
    const h = 7 + r() * 6, bend = (r() - 0.5) * 0.5, segs = 7;
    let x = 0, y = 0;
    for (let i = 0; i < segs; i++) {
      const sh = h / segs, a = bend * (i / segs);
      const g = colorize(cyl(0.2 - i * 0.012, 0.24 - i * 0.012, sh * 1.05, 7), i % 2 ? 0x7a5c3a : 0x6a4e30);
      b.add('std', g, new THREE.Matrix4().multiplyMatrices(m, mat4(x, y + sh / 2, 0, 0, 1, 1, 1, 0, -a)));
      x += Math.sin(a) * sh; y += Math.cos(a) * sh;
    }
    const n = 9;
    for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry(4.2, 1.3, 6, 1);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const px = p.getX(k) + 2.1; p.setY(k, p.getY(k) - 0.12 * px * px); p.setX(k, px); }
      g.rotateX(-Math.PI / 2); g.computeVertexNormals();
      colorize(g, 0x5d8a2e, 0.25, r);
      b.add('leaf', g, new THREE.Matrix4().multiplyMatrices(m, mat4(x, y, 0, i / n * Math.PI * 2 + r() * 0.3, 1, 1, 1, 0, -0.25 - r() * 0.3)));
    }
    for (let i = 0; i < 3; i++) b.add('std', colorize(new THREE.SphereGeometry(0.17, 6, 5), 0x4a3a1a), new THREE.Matrix4().multiplyMatrices(m, mat4(x + Math.cos(i * 2) * 0.25, y - 0.25, Math.sin(i * 2) * 0.25)));
  },
  lamp(b, m, r, opt = {}) {
    const h = opt.h || 9, col = opt.col || 0xffe2b0;
    b.add('metal', colorize(cyl(0.08, 0.13, h, 8), 0x5b6066), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
    b.add('metal', colorize(box(0.12, 0.12, 2.2), 0x5b6066), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h - 0.1, 1.0)));
    b.add('metal', colorize(box(0.42, 0.14, 0.9), 0x3b4046), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h - 0.2, 2.0)));
    b.add('emit', colorize(box(0.34, 0.04, 0.72), col), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h - 0.29, 2.0)));
    const glow = new THREE.PlaneGeometry(2.8, 2.8).rotateX(Math.PI / 2); colorize(glow, col);
    b.add('glow', glow, new THREE.Matrix4().multiplyMatrices(m, mat4(0, h - 0.34, 2.0)));
    b.lights.push({ m: new THREE.Matrix4().multiplyMatrices(m, mat4(0, 0, 2.0)), col });
  },
  sodium(b, m, r) { P.lamp(b, m, r, { h: 16, col: 0xffa040 }); },
  pine(b, m, r, opt = {}) {
    const h = 9 + r() * 9, snowy = opt.snowy;
    b.add('std', colorize(cyl(0.18, 0.3, h * 0.35, 6), 0x4a3424), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h * 0.17, 0)));
    for (let i = 0; i < 4; i++) {
      const y = h * (0.25 + i * 0.18), rad = h * (0.26 - i * 0.05);
      const g = new THREE.ConeGeometry(rad, h * 0.32, 8); colorize(g, snowy && i > 0 ? (r() < 0.5 ? 0xe9eef3 : 0x2f4a32) : 0x2a4a2c, 0.25, r);
      b.add('foliage', g, new THREE.Matrix4().multiplyMatrices(m, mat4(0, y + h * 0.12, 0, r() * 3)));
    }
  },
  cypress(b, m, r) {
    const h = 8 + r() * 6;
    b.add('std', colorize(cyl(0.12, 0.18, 1.5, 6), 0x4a3424), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 0.75, 0)));
    b.add('foliage', colorize(new THREE.SphereGeometry(1, 10, 8), 0x2e4a24, 0.2, r), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2 + 0.8, 0, 0, 1.1, h / 2, 1.1)));
  },
  birch(b, m, r) {
    const h = 7 + r() * 5;
    b.add('std', colorize(cyl(0.1, 0.16, h, 6), 0xe8e4dc), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
    for (let i = 0; i < 3; i++) b.add('foliage', colorize(new THREE.IcosahedronGeometry(1.6 + r(), 1), 0x6f8f3a, 0.3, r), new THREE.Matrix4().multiplyMatrices(m, mat4((r() - 0.5) * 1.5, h * (0.7 + i * 0.12), (r() - 0.5) * 1.5)));
  },
  tree(b, m, r) {
    const h = 5 + r() * 4;
    b.add('std', colorize(cyl(0.18, 0.28, h, 6), 0x5a4030), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
    for (let i = 0; i < 4; i++) b.add('foliage', colorize(new THREE.IcosahedronGeometry(2 + r() * 1.2, 1), 0x4f7a32, 0.3, r), new THREE.Matrix4().multiplyMatrices(m, mat4((r() - 0.5) * 2.4, h + (r() - 0.3) * 1.5, (r() - 0.5) * 2.4)));
  },
  jungle(b, m, r) {
    const h = 12 + r() * 10;
    b.add('std', colorize(cyl(0.3, 0.6, h, 7), 0x5c4a36), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
    for (let i = 0; i < 5; i++) b.add('foliage', colorize(new THREE.IcosahedronGeometry(3.5 + r() * 2, 1), 0x2f6a2a, 0.35, r), new THREE.Matrix4().multiplyMatrices(m, mat4((r() - 0.5) * 6, h + (r() - 0.5) * 2, (r() - 0.5) * 6, 0, 1, 0.6, 1)));
  },
  rock(b, m, r, opt = {}) {
    const s = opt.s || 1 + r() * 3;
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, seed = (r() * 1000) | 0;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 0.7 + noise2(x * 2 + seed, z * 2 + y, seed) * 0.6; p.setXYZ(i, x * k, y * k * 0.75, z * k); }
    g.computeVertexNormals();
    colorize(g, opt.col || 0x7a7670, 0.3, r);
    b.add('std', g, new THREE.Matrix4().multiplyMatrices(m, mat4(0, s * 0.3, 0, r() * 6, s * (0.8 + r() * 0.6), s, s * (0.8 + r() * 0.6))));
  },
  mesa(b, m, r, opt = {}) {
    const h = 40 + r() * 90, rad = 30 + r() * 60, seg = 18, seed = (r() * 999) | 0;
    const g = new THREE.CylinderGeometry(rad * 0.85, rad, h, seg, 6), p = g.attributes.position;
    const cols = new Float32Array(p.count * 3), c = new THREE.Color(), bands = [0xb5532e, 0xc8743f, 0x9a4428, 0xd89a5a];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const k = 0.75 + noise2(Math.cos(a) * 3 + seed, Math.sin(a) * 3 + y * 0.02, seed) * 0.5;
      p.setX(i, x * k); p.setZ(i, z * k);
      c.set(bands[Math.floor((y / h + 0.5) * 7 + noise2(a * 2, y * 0.05, seed) * 2) % bands.length]);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
    b.add('std', g, new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2 - 4, 0)));
  },
  ruin(b, m, r) {
    const n = 3 + Math.floor(r() * 4), col = 0xd8b88a;
    for (let i = 0; i < n; i++) { const h = 3 + r() * 7; b.add('std', colorize(cyl(0.55, 0.65, h, 10), col, 0.15, r), new THREE.Matrix4().multiplyMatrices(m, mat4(i * 3.2, h / 2, 0))); }
    b.add('std', colorize(box(n * 3.2, 0.9, 1.6), col, 0.1, r), new THREE.Matrix4().multiplyMatrices(m, mat4((n - 1) * 1.6, 7.6, 0, 0, 1, 1, 1, 0, 0.06)));
  },
  derrick(b, m, r) {
    const c = 0x2a2a2e;
    b.add('metal', colorize(box(3, 0.6, 1.6), 0x444444), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 0.3, 0)));
    b.add('metal', colorize(box(0.25, 4, 0.25), c), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 2.4, 0.5, 0, 1, 1, 1, 0.2)));
    b.add('metal', colorize(box(0.25, 4, 0.25), c), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 2.4, -0.5, 0, 1, 1, 1, -0.2)));
    b.add('metal', colorize(box(0.4, 0.5, 6), 0xd4a017), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 4.4, 0, Math.PI / 2, 1, 1, 1, 0.15)));
    b.add('metal', colorize(box(0.6, 1.8, 0.8), 0xd4a017), new THREE.Matrix4().multiplyMatrices(m, mat4(3, 3.8, 0)));
  },
  pylon(b, m, r) {
    const h = 32, c = 0x8a9096;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add('metal', colorize(box(0.3, h, 0.3), c), new THREE.Matrix4().multiplyMatrices(m, mat4(sx * 1.6, h / 2, sz * 1.6, 0, 1, 1, 1, sz * -0.06, sx * 0.06)));
    for (let k = 0; k < 3; k++) b.add('metal', colorize(box(9 - k * 2, 0.4, 0.4), c), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h * (0.6 + k * 0.15), 0)));
  },
  billboard(b, m, r, opt = {}) {
    const i = opt.ad ?? Math.floor(r() * AD_COUNT), h = 6;
    for (const sx of [-2.6, 2.6]) b.add('metal', colorize(cyl(0.18, 0.2, h, 8), 0x50555c), new THREE.Matrix4().multiplyMatrices(m, mat4(sx, h / 2, 0)));
    b.add('metal', colorize(box(8.4, 4.4, 0.3), 0x2a2d31), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h + 1.8, -0.1)));
    b.add('ad:' + i, new THREE.PlaneGeometry(8, 4), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h + 1.8, 0.07)));
  },
  neonsign(b, m, r, opt = {}) {
    const i = opt.i ?? Math.floor(r() * NEON_COUNT), w = opt.w || 7, h = w * 0.375;
    b.add('neon:' + i, new THREE.PlaneGeometry(w, h), new THREE.Matrix4().multiplyMatrices(m, mat4(0, opt.y || 6, 0.05)));
    b.add('metal', colorize(box(w + 0.3, h + 0.3, 0.2), 0x111114), new THREE.Matrix4().multiplyMatrices(m, mat4(0, opt.y || 6, -0.1)));
    if (!opt.wall) b.add('metal', colorize(cyl(0.15, 0.15, opt.y || 6, 6), 0x222226), new THREE.Matrix4().multiplyMatrices(m, mat4(0, (opt.y || 6) / 2, -0.1)));
  },
  holo(b, m, r) {
    const col = [0x30e0ff, 0xff40d0, 0x7aff5a][Math.floor(r() * 3)];
    for (let k = 0; k < 3; k++) b.add('emit', colorize(new THREE.TorusGeometry(2.4 + k * 0.6, 0.06, 6, 40), col), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 9 + k * 1.2, 0, r() * 3, 1, 1, 1, Math.PI / 2 + (r() - 0.5) * 0.4)));
    b.add('metal', colorize(cyl(0.25, 0.4, 9, 8), 0x1a1a1e), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 4.5, 0)));
  },
  umbrella(b, m, r) {
    const col = [0xe63946, 0xf1faee, 0x1d3557, 0xffb703][Math.floor(r() * 4)];
    b.add('std', colorize(cyl(0.04, 0.04, 2.4, 5), 0xdddddd), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 1.2, 0)));
    b.add('std', colorize(new THREE.ConeGeometry(1.4, 0.6, 10), col), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 2.5, 0)));
  },
  sheep(b, m, r) {
    b.add('std', colorize(new THREE.SphereGeometry(0.5, 7, 5), 0xeeeae0), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 0.6, 0, 0, 1.3, 0.85, 0.9)));
    b.add('std', colorize(new THREE.SphereGeometry(0.2, 6, 4), 0x222222), new THREE.Matrix4().multiplyMatrices(m, mat4(0.65, 0.7, 0)));
  },
  trafficlight(b, m, r) {
    b.add('metal', colorize(cyl(0.1, 0.12, 6, 8), 0x3a3d42), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 3, 0)));
    b.add('metal', colorize(box(0.12, 0.12, 5), 0x3a3d42), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 5.9, 2.4)));
    b.add('metal', colorize(box(0.4, 1.1, 0.35), 0x1a1a1a), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 5.4, 4.6)));
    [0xff2a1a, 0xffb000, 0x30ff60].forEach((c, k) => b.add('emit', colorize(new THREE.CircleGeometry(0.12, 10), k === 2 ? c : 0x222222), new THREE.Matrix4().multiplyMatrices(m, mat4(0.21, 5.75 - k * 0.33, 4.6, Math.PI / 2))));
  },
  container(b, m, r, opt = {}) {
    const cols = [0xc0392b, 0x2471a3, 0x1e8449, 0xd68910, 0x7d3c98, 0x839192, 0xb9770e, 0x17a589];
    const stack = opt.stack || 1 + Math.floor(r() * 4);
    for (let k = 0; k < stack; k++) {
      const g = facadeBox(12.2, 2.6, 2.45); colorize(g, cols[Math.floor(r() * cols.length)], 0.15, r);
      b.add('facade:industrial', g, new THREE.Matrix4().multiplyMatrices(m, mat4((r() - 0.5) * 0.4, 1.3 + k * 2.62, 0, (r() - 0.5) * 0.03)));
    }
  },
  crane(b, m, r) {
    const c = r() < 0.5 ? 0xd35400 : 0x2471a3, h = 38;
    for (const sx of [-7, 7]) for (const sz of [-5, 5]) b.add('metal', colorize(box(1, h, 1), c), new THREE.Matrix4().multiplyMatrices(m, mat4(sx, h / 2, sz)));
    b.add('metal', colorize(box(16, 2, 12), c), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h, 0)));
    b.add('metal', colorize(box(2, 2.2, 60), c), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h + 2, 18)));
    b.add('metal', colorize(box(4, 3, 5), 0x333333), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h - 2, 26)));
    b.add('emit', colorize(new THREE.SphereGeometry(0.4, 6, 4), 0xff2020), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h + 3.4, 47)));
  },
  tank(b, m, r) {
    const rad = 8 + r() * 8, h = 10 + r() * 8;
    b.add('metal', colorize(cyl(rad, rad, h, 24), 0xd5d8dc, 0.1, r), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
    b.add('metal', colorize(new THREE.SphereGeometry(rad, 24, 6, 0, Math.PI * 2, 0, 0.5), 0xc5c8cc), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h - rad * Math.cos(0.5), 0)));
  },
  pole(b, m) {
    b.add('std', colorize(cyl(0.05, 0.05, 2.2, 5), 0xff6a00), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 1.1, 0)));
    b.add('std', colorize(cyl(0.052, 0.052, 0.4, 5), 0x111111), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 1.9, 0)));
  },
  lift(b, m) {
    b.add('metal', colorize(cyl(0.35, 0.45, 14, 8), 0x8a8f96), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 7, 0)));
    b.add('metal', colorize(box(6, 0.4, 0.5), 0x6a6f76), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 14, 0)));
  },
  stonewall(b, m, r) {
    for (let k = 0; k < 6; k++) b.add('std', colorize(box(3.2, 0.8 + r() * 0.3, 0.7), 0x7a7870, 0.2, r), new THREE.Matrix4().multiplyMatrices(m, mat4(k * 3.1, 0.4, (r() - 0.5) * 0.2, (r() - 0.5) * 0.1)));
  },
  chalet(b, m, r) {
    const w = 10 + r() * 4, d = 8 + r() * 3, h = 6.5;
    b.add('facade:chalet', colorize(facadeBox(w, h, d), 0xffffff, 0.1, r), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
    const roof = new THREE.CylinderGeometry(0.01, d * 0.78, w * 1.15, 4, 1); roof.rotateZ(Math.PI / 2); roof.rotateX(Math.PI / 4);
    colorize(roof, r() < 0.6 ? 0xf2f5f8 : 0x5a3a24);
    b.add('std', roof, new THREE.Matrix4().multiplyMatrices(m, mat4(0, h + d * 0.28, 0, 0, 1, 0.55, 1)));
  },
  hut(b, m, r) {
    const w = 6, d = 5, h = 3.2;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add('std', colorize(cyl(0.15, 0.15, 3, 5), 0x5a4030), new THREE.Matrix4().multiplyMatrices(m, mat4(sx * w * 0.42, 1.5, sz * d * 0.42)));
    b.add('facade:hut', colorize(facadeBox(w, h, d), 0xffffff), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 3 + h / 2, 0)));
    b.add('std', colorize(new THREE.ConeGeometry(w * 0.85, 3, 4), 0xc9a45c, 0.1, r), new THREE.Matrix4().multiplyMatrices(m, mat4(0, 3 + h + 1.5, 0, Math.PI / 4)));
  },
  castle(b, m, r) {
    const rad = 5, h = 22;
    b.add('facade:stone', colorize(cyl(rad, rad * 1.1, h, 16), 0xffffff), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; b.add('std', colorize(box(1.2, 1.4, 1.2), 0x8c877c), new THREE.Matrix4().multiplyMatrices(m, mat4(Math.cos(a) * rad, h + 0.7, Math.sin(a) * rad, -a))); }
    b.add('facade:stone', colorize(facadeBox(22, 12, 4), 0xffffff), new THREE.Matrix4().multiplyMatrices(m, mat4(14, 6, 0)));
  },
};

// a building on the batch, base centre at the matrix origin
export function building(b, m, w, d, h, style, tint, r, opt = {}) {
  const key = 'facade:' + style;
  if (style === 'glass' && h > 60 && r() < 0.7) {
    // setback tower
    let y = 0, ww = w, dd = d;
    const tiers = 2 + Math.floor(r() * 2);
    for (let k = 0; k < tiers; k++) {
      const hh = h * (k === 0 ? 0.55 : 0.45 / (tiers - 1));
      b.add(key, colorize(facadeBox(ww, hh, dd), tint), new THREE.Matrix4().multiplyMatrices(m, mat4(0, y + hh / 2, 0)));
      y += hh; ww *= 0.78; dd *= 0.78;
    }
    b.add('metal', colorize(cyl(0.3, 0.6, h * 0.12, 6), 0x9aa0a6), new THREE.Matrix4().multiplyMatrices(m, mat4(0, y + h * 0.06, 0)));
    b.add('emit', colorize(new THREE.SphereGeometry(0.6, 6, 4), 0xff2020), new THREE.Matrix4().multiplyMatrices(m, mat4(0, y + h * 0.12, 0)));
    return;
  }
  b.add(key, colorize(facadeBox(w, h, d), tint), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h / 2, 0)));
  const top = new THREE.PlaneGeometry(w * 0.98, d * 0.98).rotateX(-Math.PI / 2);
  b.add('roof', colorize(top, 0xbfbfbf), new THREE.Matrix4().multiplyMatrices(m, mat4(0, h + 0.05, 0)));
  if (style === 'villa') {
    if (r() < 0.6) { const roof = new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3, 4); colorize(roof, 0xb5532e, 0.15, r); b.add('std', roof, new THREE.Matrix4().multiplyMatrices(m, mat4(0, h + 1.5, 0, Math.PI / 4, w / Math.max(w, d), 1, d / Math.max(w, d)))); }
  } else if (opt.rooftop !== false && h > 10) {
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) b.add('metal', colorize(box(2 + r() * 3, 1.5 + r() * 2, 2 + r() * 3), 0x8a8e94), new THREE.Matrix4().multiplyMatrices(m, mat4((r() - 0.5) * w * 0.6, h + 1, (r() - 0.5) * d * 0.6)));
  }
}
