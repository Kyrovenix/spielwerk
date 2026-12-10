// Level construction and everything in a level that moves or can be touched.
// Levels are written as a path: each piece is placed after the previous one with a gap,
// a rise, a sideways offset and a turn, so the jumps stay readable in the level data.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Collider, Space, sphereHit } from './physics.js';
import { HERO } from './hero.js';

const D2R = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const yawQ = (a) => new THREE.Quaternion().setFromAxisAngle(UP, -a);
const fwd = (a) => new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
const right = (a) => new THREE.Vector3(Math.cos(a), 0, Math.sin(a));

// ---------- colours ----------
const COL = {
  grass: ['#7cbc4c', '#6fae45', '#88c457', '#79b04a'], dirt: '#8a6440', rock: ['#827d76', '#8e8880', '#75716b', '#9a948b'],
  snow: ['#f3f7fb', '#e9f0f7', '#f8fbfe'], ice: ['#bfe8f7', '#aee0f4', '#cdeefa'], stone: ['#c2bbaf', '#b5ad9f', '#cbc4b8'],
  wood: ['#a8794a', '#9a6c40', '#b3845a'], woodDark: '#5e4026', sand: ['#d8b98a', '#ccab78'], moss: ['#6d8f4a', '#5f8040'],
  hay: ['#e6c66c', '#dbb95e', '#edd27e', '#d4ae52'], haySide: ['#cfa64c', '#c49a44', '#d8b257'],
  cloud: ['#ffffff', '#f5f8fc', '#edf3fa'], cloudLow: ['#dfe7f2', '#d5e0ee'],
  bark: ['#6e4a2c', '#62421f', '#7a5534'], barkEnd: '#d9b98c',
};
const C = new THREE.Color();
const pick = (arr, r) => (Array.isArray(arr) ? arr[Math.floor(r * arr.length) % arr.length] : arr);

// Geometry in world space with a colour per vertex. painter(n, p, r) returns a colour string.
function paint(geo, m, painter) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  if (m) g.applyMatrix4(m);
  const P = g.attributes.position, N = g.attributes.normal, cols = new Float32Array(P.count * 3);
  const n = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) {
    // one colour per triangle: crisp, low-poly look
    p.set((P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3);
    n.set(N.getX(i) + N.getX(i + 1) + N.getX(i + 2), N.getY(i) + N.getY(i + 1) + N.getY(i + 2), N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2)).normalize();
    C.set(painter(n, p, hash3(p.x * 1.7, p.y * 1.3, p.z * 1.9)));
    for (let k = 0; k < 3; k++) { cols[(i + k) * 3] = C.r; cols[(i + k) * 3 + 1] = C.g; cols[(i + k) * 3 + 2] = C.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

// rough rock: vertices pushed in and out a little
function jitter(geo, amt, seed, keepTop = Infinity) {
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (y >= keepTop) continue;
    const h = hash3(x * 3.1 + seed, y * 2.7, z * 3.3 - seed);
    const k = 1 + (h - 0.5) * amt;
    P.setXYZ(i, x * k, y + (hash3(x, z, y + seed) - 0.5) * amt * 0.5, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

const M4 = (pos, q, s) => new THREE.Matrix4().compose(pos, q || new THREE.Quaternion(), s || new THREE.Vector3(1, 1, 1));

// ---------- the level ----------
export class Level {
  constructor(scene, Q, def, mats) {
    this.scene = scene;
    this.Q = Q;
    this.def = def;
    this.mats = mats;
    this.space = new Space();
    this.rnd = mulberry(def.seed || 7);
    this.buckets = new Map();
    this.dyn = []; // moving things with update(t)
    this.movers = []; this.spinners = []; this.crumbles = []; this.pads = []; this.sweepers = [];
    this.beetles = []; this.winds = []; this.gems = []; this.edels = []; this.cps = []; this.hints = []; this.hazards = [];
    this.pieces = [];
    this.treeList = []; this.rocksDecor = []; this.flowers = [];
    this.zones = [];
    this.meshes = [];
    this.t = 0;
    this.min = new THREE.Vector3(Infinity, Infinity, Infinity);
    this.max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    // path cursor
    this.P = new THREE.Vector3();
    this.hd = 0;
    this.last = null;
    this.prevExit = new THREE.Vector3();
    this.style = def.style || 'grass';
    def.build(this);
    this.flush();
    this.buildInstanced();
    this.killY = this.min.y - 22;
    this.center = new THREE.Vector3().addVectors(this.min, this.max).multiplyScalar(0.5);
  }

  // ---------- path ----------
  start(x, y, z, heading = 0) { this.P.set(x, y, z); this.hd = heading * D2R; this.prevExit.copy(this.P); return this; }

  entry(o) {
    this.colStart = this.space.list.length;
    this.hd += (o.turn || 0) * D2R;
    this.prevExit.copy(this.P);
    const e = this.P.clone().addScaledVector(fwd(this.hd), o.gap ?? 0).addScaledVector(right(this.hd), o.side || 0);
    e.y += o.rise || 0;
    this.entryP = e;
    return e;
  }

  grow(p, r = 0) {
    this.min.set(Math.min(this.min.x, p.x - r), Math.min(this.min.y, p.y), Math.min(this.min.z, p.z - r));
    this.max.set(Math.max(this.max.x, p.x + r), Math.max(this.max.y, p.y), Math.max(this.max.z, p.z + r));
  }

  piece(info) {
    info.entry = this.entryP.clone();
    info.from = this.prevExit.clone();
    info.parent = this.last;
    info.branch = this.inBranch > 0;
    info.idx = this.pieces.length;
    for (let i = this.colStart; i < this.space.list.length; i++) if (!this.space.list[i].piece) this.space.list[i].piece = info;
    this.pieces.push(info);
    this.last = info;
    this.grow(info.c, Math.max(info.w || 0, info.d || 0, (info.r || 0) * 2));
    return this;
  }

  // local frame of the last piece: x right, y up, z forward
  local(x = 0, y = 0, z = 0, base = this.last) {
    return base.c.clone().addScaledVector(right(base.hd), x).addScaledVector(fwd(base.hd), z).add(new THREE.Vector3(0, y, 0));
  }

  // continue from the side of the last piece (s = -1 left, 1 right), z along it
  fromSide(s = 1, z = 0) {
    const L = this.last, half = L.r ?? L.w / 2;
    this.P.copy(this.local(s * half, 0, z));
    this.hd = L.hd + (s * Math.PI) / 2;
    return this;
  }

  // runs fn from the current point and comes back afterwards (side paths)
  branch(fn) {
    const P = this.P.clone(), hd = this.hd, last = this.last, prev = this.prevExit.clone();
    this.inBranch = (this.inBranch || 0) + 1;
    fn(this);
    this.inBranch--;
    this.P.copy(P); this.hd = hd; this.last = last; this.prevExit.copy(prev);
    return this;
  }

  // ---------- static pieces ----------
  // box platform: w across, d along the path, top at the entry height
  plat(o = {}) {
    const w = o.w ?? 5, d = o.d ?? 5, th = o.th ?? 1.4, style = o.style || this.style;
    const e = this.entry(o), hd = this.hd, q = yawQ(hd);
    const c = e.clone().addScaledVector(fwd(hd), d / 2);
    this.slab(c, w, d, th, q, style, o);
    this.P.copy(c).addScaledVector(fwd(hd), d / 2);
    return this.piece({ kind: 'plat', c, w, d, hd, style, top: c.y });
  }

  // round platform
  pillar(o = {}) {
    const r = o.r ?? 2, th = o.th ?? 1.4, style = o.style || this.style;
    const e = this.entry(o), hd = this.hd;
    const c = e.clone().addScaledVector(fwd(hd), r);
    this.disc(c, r, th, style, o);
    this.P.copy(c).addScaledVector(fwd(hd), r);
    return this.piece({ kind: 'pillar', c, r, w: r * 2, d: r * 2, hd, style, top: c.y });
  }

  // slope: climbs `rise` over `len` (o.up), stays walkable below ~45°
  ramp(o = {}) {
    const w = o.w ?? 4, len = o.len ?? 8, up = o.up ?? 3, th = 1.2, style = o.style || this.style;
    const e = this.entry(o), hd = this.hd;
    const ang = Math.atan2(up, len), L = Math.hypot(len, up);
    const q = yawQ(hd).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ang));
    const nrm = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const mid = e.clone().addScaledVector(fwd(hd), len / 2); mid.y += up / 2;
    const c = mid.clone().addScaledVector(nrm, -th / 2);
    this.space.add(Collider.box(c.x, c.y, c.z, w / 2, th / 2, L / 2, q, { surf: style }));
    const top = this.topColor(style);
    this.addStatic('rock', new THREE.BoxGeometry(w, th, L), M4(c, q), (n, p, r) => (n.y > 0.5 ? pick(top, r) : this.sideColor(style, p.y - mid.y + up / 2, r)));
    if (style !== 'ice' && style !== 'wood') {
      const lc = mid.clone().addScaledVector(nrm, 0.02);
      this.addStatic('soft', new THREE.BoxGeometry(w + 0.16, 0.24, L + 0.02, 3, 1, 6), M4(lc, q), (n, p, r) => (n.y > 0.5 ? pick(top, r) : pick(top, r * 0.5)));
    }
    this.P.copy(e).addScaledVector(fwd(hd), len); this.P.y += up;
    return this.piece({ kind: 'ramp', c: mid, w, d: len, up, hd, style, top: mid.y });
  }

  // wooden plank bridge, may climb a little
  bridge(o = {}) {
    const len = o.len ?? 8, w = o.w ?? 1.8, up = o.up ?? 0;
    const e = this.entry(o), hd = this.hd;
    const ang = Math.atan2(up, len), L = Math.hypot(len, up);
    const q = yawQ(hd).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ang));
    const mid = e.clone().addScaledVector(fwd(hd), len / 2); mid.y += up / 2;
    const nrm = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const cc = mid.clone().addScaledVector(nrm, -0.15);
    this.space.add(Collider.box(cc.x, cc.y, cc.z, w / 2, 0.15, L / 2, q, { surf: 'wood' }));
    const n = Math.max(2, Math.round(L / 0.5));
    const sag = o.sag ?? Math.min(0.35, L * 0.025);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, s = Math.sin(k * Math.PI) * sag;
      const pc = e.clone().addScaledVector(fwd(hd), len * k); pc.y += up * k - 0.07 - s * 0.3;
      const pq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, (this.rnd() - 0.5) * 0.06));
      this.addStatic('wood', new THREE.BoxGeometry(w * (0.92 + this.rnd() * 0.1), 0.1, 0.4), M4(pc, pq), (nn, p, r) => pick(COL.wood, r));
    }
    // ropes and posts
    for (const s of [-1, 1]) {
      for (const k of [0, 1]) {
        const pp = e.clone().addScaledVector(fwd(hd), len * k).addScaledVector(right(hd), (w / 2 + 0.08) * s); pp.y += up * k + 0.35;
        this.addStatic('wood', new THREE.CylinderGeometry(0.07, 0.08, 1.3, 6), M4(pp), () => COL.woodDark);
      }
      const segs = 8;
      for (let i = 0; i < segs; i++) {
        const k0 = i / segs, k1 = (i + 1) / segs;
        const a = e.clone().addScaledVector(fwd(hd), len * k0).addScaledVector(right(hd), (w / 2 + 0.08) * s); a.y += up * k0 + 0.95 - Math.sin(k0 * Math.PI) * sag * 1.4;
        const b = e.clone().addScaledVector(fwd(hd), len * k1).addScaledVector(right(hd), (w / 2 + 0.08) * s); b.y += up * k1 + 0.95 - Math.sin(k1 * Math.PI) * sag * 1.4;
        const l = a.distanceTo(b), m = a.clone().add(b).multiplyScalar(0.5);
        const rq = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
        this.addStatic('wood', new THREE.CylinderGeometry(0.025, 0.025, l, 4), M4(m, rq), () => '#d8c49a');
      }
    }
    this.P.copy(e).addScaledVector(fwd(hd), len); this.P.y += up;
    return this.piece({ kind: 'bridge', c: mid, w, d: len, hd, style: 'wood', top: mid.y });
  }

  // round log lying along the path: a narrow balance walk, top at the entry height
  log(o = {}) {
    const len = o.len ?? 7, r = o.r ?? 0.55;
    const e = this.entry(o), hd = this.hd;
    const q = yawQ(hd).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    const c = e.clone().addScaledVector(fwd(hd), len / 2); c.y -= r;
    this.space.add(Collider.cyl(c.x, c.y, c.z, r, len / 2, q, { surf: 'wood' }));
    this.addStatic('wood', new THREE.CylinderGeometry(r, r * 0.94, len, 11, 3), M4(c, q), (n, p, rr) => {
      const along = new THREE.Vector3(p.x - c.x, p.y - c.y, p.z - c.z).dot(fwd(hd));
      return Math.abs(along) > len / 2 - 0.02 && Math.abs(n.dot(fwd(hd))) > 0.7 ? COL.barkEnd : pick(COL.bark, rr);
    });
    // stubs of broken branches
    for (let i = 0; i < 2; i++) {
      const k = (i + 0.5) / 2, s = i ? 1 : -1;
      const sp = c.clone().addScaledVector(fwd(hd), (k - 0.5) * len * 0.7).addScaledVector(right(hd), s * r * 0.85);
      const sq = yawQ(hd).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * 1.1));
      this.addStatic('wood', new THREE.CylinderGeometry(0.07, 0.11, 0.6, 6), M4(sp, sq), (n, p, rr) => pick(COL.bark, rr));
    }
    // moss on top here and there
    if (this.style !== 'snow') for (let i = 0; i < 3; i++) {
      const mp = e.clone().addScaledVector(fwd(hd), len * (0.2 + i * 0.3)); mp.y += 0.01;
      this.addStatic('soft', new THREE.SphereGeometry(0.22, 6, 4).scale(1.4, 0.35, 1.8), M4(mp, yawQ(hd)), (n, p, rr) => pick(COL.moss, rr));
    }
    this.P.copy(e).addScaledVector(fwd(hd), len);
    return this.piece({ kind: 'log', c: e.clone().addScaledVector(fwd(hd), len / 2), w: r * 2, d: len, hd, style: 'wood', top: e.y });
  }

  // flat cloud you can stand on (soft, a little bigger than it looks from the side)
  cloud(o = {}) {
    const r = o.r ?? 3, th = 1.0;
    const e = this.entry(o), hd = this.hd;
    const c = e.clone().addScaledVector(fwd(hd), r);
    this.space.add(Collider.cyl(c.x, c.y - th / 2, c.z, r, th / 2, null, { surf: 'snow' }));
    this.puffs(c, r, th);
    this.P.copy(c).addScaledVector(fwd(hd), r);
    return this.piece({ kind: 'cloud', c, r, w: r * 2, d: r * 2, hd, style: 'cloud', top: c.y });
  }

  // a floating hut: land on the porch, double jump onto the roof, run up to the ridge
  chalet(o = {}) {
    const w = o.w ?? 7, porch = 2.6, hut = 6, back = 0.6, d = porch + hut + back, wall = 2.2, ridge = 2.1, th = 1.4;
    const e = this.entry(o), hd = this.hd, q = yawQ(hd);
    const c = e.clone().addScaledVector(fwd(hd), d / 2);
    this.slab(c, w, d, th, q, 'grass', {});
    const L = (x, y, z) => e.clone().addScaledVector(right(hd), x).addScaledVector(fwd(hd), z).add(new THREE.Vector3(0, y, 0));
    const hw = w - 1.6, z0 = porch, z1 = porch + hut, zm = (z0 + z1) / 2;
    // log walls
    const bc = L(0, wall / 2, zm);
    this.space.add(Collider.box(bc.x, bc.y, bc.z, hw / 2, wall / 2, hut / 2, q, { surf: 'wood' }));
    const ac = L(0, wall + 0.55, zm);
    this.space.add(Collider.box(ac.x, ac.y, ac.z, hw / 2, 0.55, hut * 0.3, q, { surf: 'wood' })).noCam = true;
    this.addStatic('wood', new THREE.BoxGeometry(hw, wall, hut, 1, 6, 1), M4(bc, q), (n, p) => (Math.floor((p.y - e.y) / (wall / 6)) % 2 ? '#7a5232' : '#6a4529'));
    this.addStatic('rock', new THREE.BoxGeometry(hw + 0.2, 0.35, hut + 0.2), M4(L(0, 0.17, zm), q), (n, p, r) => pick(COL.rock, r));
    // windows with red and white shutters, the door, flower boxes
    for (const s of [-1, 1]) {
      const wp = L(s * 1.1, 1.25, z0 - 0.04);
      this.addStatic('wood', new THREE.BoxGeometry(0.8, 0.7, 0.08), M4(wp, q), () => '#2c3440');
      this.addStatic('wood', new THREE.BoxGeometry(0.96, 0.86, 0.05), M4(L(s * 1.1, 1.25, z0 - 0.02), q), () => '#efe6d6');
      for (const t of [-1, 1]) this.addStatic('wood', new THREE.BoxGeometry(0.34, 0.8, 0.06), M4(L(s * 1.1 + t * 0.62, 1.25, z0 - 0.07), q), (n, p) => (Math.floor((p.y - e.y) * 9) % 2 ? '#c8261d' : '#f3eee4'));
      this.addStatic('wood', new THREE.BoxGeometry(0.9, 0.18, 0.22), M4(L(s * 1.1, 0.82, z0 - 0.14), q), () => '#5e4026');
      for (let i = 0; i < 4; i++) this.addStatic('soft', new THREE.IcosahedronGeometry(0.09, 0), M4(L(s * 1.1 - 0.3 + i * 0.2, 0.97, z0 - 0.16), q), () => (i % 2 ? '#e2342b' : '#ff5a4a'));
    }
    this.addStatic('wood', new THREE.BoxGeometry(0.8, 1.7, 0.08), M4(L(0, 0.85, z0 - 0.04), q), () => '#5a3a20');
    // gables and the roof: two slopes meeting at the ridge across the path
    const prism = (pw, base, h) => {
      const v = [], y0 = 0, A = [0, y0, -base / 2], B = [0, y0, base / 2], T = [0, y0 + h, 0];
      const X = (pt, x) => [x, pt[1], pt[2]];
      const tri = (a, b, cc) => v.push(...a, ...b, ...cc);
      tri(X(A, -pw / 2), X(B, -pw / 2), X(T, -pw / 2)); tri(X(A, pw / 2), X(T, pw / 2), X(B, pw / 2));
      tri(X(A, -pw / 2), X(T, -pw / 2), X(T, pw / 2)); tri(X(A, -pw / 2), X(T, pw / 2), X(A, pw / 2));
      tri(X(B, -pw / 2), X(B, pw / 2), X(T, pw / 2)); tri(X(B, -pw / 2), X(T, pw / 2), X(T, -pw / 2));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      return g;
    };
    this.addStatic('wood', prism(hw, hut, ridge), M4(L(0, wall, zm), q), (n, p) => (Math.floor((p.x + p.z) * 3) % 2 ? '#8a5c34' : '#7a5232'));
    const half = hut / 2 + 0.5, ang = Math.atan2(ridge, hut / 2), slope = Math.hypot(half, ridge * (half / (hut / 2)));
    for (const s of [-1, 1]) {
      const rq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), s * ang));
      const nrm = new THREE.Vector3(0, 1, 0).applyQuaternion(rq);
      const mid = L(0, wall + ridge * (1 - half / hut), zm - s * (half / 2)).addScaledVector(nrm, 0.14);
      // the collider is thicker than the slates, downward, so nobody slips into the attic
      const cm = mid.clone().addScaledVector(nrm, -0.26);
      this.space.add(Collider.box(cm.x, cm.y, cm.z, w / 2, 0.42, slope / 2, rq, { surf: 'wood' }));
      this.addStatic('rock', new THREE.BoxGeometry(w, 0.32, slope, 1, 1, 8), M4(mid, rq), (n, p, r) => (n.dot(nrm) > 0.5 ? (Math.floor((p.y - e.y) * 2.6) % 2 ? '#6b5a4c' : '#5c4d41') : '#4a3a2c'));
    }
    // chimney
    this.addStatic('rock', jitter(new THREE.BoxGeometry(0.6, 1.4, 0.6, 1, 2, 1), 0.06, 3), M4(L(hw * 0.28, wall + ridge * 0.55, zm + 1.1), q), (n, p, r) => pick(COL.stone, r));
    this.P.copy(L(0, wall + 0.05, z1));
    this.piece({ kind: 'chalet', c, w, d, hd, style: 'grass', top: c.y });
    return this;
  }

  // a new part of the climb starts on the last piece (name, music, building style)
  zone(o = {}) {
    this.zones.push({ y: this.last.top, name: o.name, sub: o.sub || '', music: o.music ?? this.zones.length, idx: this.zones.length });
    if (o.style) this.style = o.style;
    return this;
  }

  // ---------- moving pieces ----------
  // platform moving back and forth. axis: 'fwd' (along the path, the next gap counts from
  // the far end), 'side' (across, around the path) or 'up' (the next gap counts from the top)
  mover(o = {}) {
    const w = o.w ?? 3, d = o.d ?? 3, th = 0.6, travel = o.travel ?? 6, axis = o.axis || 'fwd';
    const e = this.entry(o), hd = this.hd, q = yawQ(hd);
    const a = e.clone().addScaledVector(fwd(hd), d / 2);
    const dir = axis === 'fwd' ? fwd(hd) : axis === 'side' ? right(hd) : UP.clone();
    if (axis === 'side') a.addScaledVector(dir, -travel / 2);
    const b = a.clone().addScaledVector(dir, travel);
    const mesh = this.raft(w, d, th, o.style || 'wood');
    const col = Collider.box(0, 0, 0, w / 2, th / 2, d / 2, q, { surf: o.style === 'ice' ? 'ice' : 'wood' });
    const m = {
      kind: 'mover', a, b, period: o.period ?? 4, phase: o.phase ?? 0, mesh, col, q, top: new THREE.Vector3(), prev: new THREE.Vector3(), vy: 0, moves: true,
      at(t, out) { const s = (1 - Math.cos(((t / this.period + this.phase) % 1) * Math.PI * 2)) / 2; return out.lerpVectors(this.a, this.b, s); },
      update(t, h) {
        this.prev.copy(this.top);
        this.at(t, this.top);
        this.col.c.copy(this.top); this.col.c.y -= th / 2;
        this.mesh.position.copy(this.top);
        this.vy = h > 0 ? (this.top.y - this.prev.y) / h : 0;
      },
      carry(p) { p.x += this.top.x - this.prev.x; p.y += this.top.y - this.prev.y; p.z += this.top.z - this.prev.z; return 0; },
    };
    col.obj = m;
    m.update(0, 0); m.prev.copy(m.top);
    mesh.quaternion.copy(q);
    this.space.add(col);
    this.dyn.push(m); this.movers.push(m);
    this.grow(a, Math.max(w, d)); this.grow(b, Math.max(w, d));
    const far = axis === 'fwd' ? b : a.clone().addScaledVector(dir, axis === 'side' ? travel / 2 : travel);
    this.P.copy(far).addScaledVector(fwd(hd), d / 2);
    return this.piece({ kind: 'mover', c: a.clone(), w, d, hd, style: 'wood', top: a.y, obj: m });
  }

  // rotating disc; o.speed in rad/s (positive turns clockwise seen from above)
  spinner(o = {}) {
    const r = o.r ?? 3.5, th = 0.7, style = o.style || 'stone';
    const e = this.entry(o), hd = this.hd;
    const c = e.clone().addScaledVector(fwd(hd), r);
    const g = new THREE.Group();
    const top = this.topColor(style);
    const disc = paint(new THREE.CylinderGeometry(r, r, th, 32, 1), M4(new THREE.Vector3(0, -th / 2, 0)), (n, p, rr) => {
      if (n.y > 0.5) { const a = Math.atan2(p.z, p.x); return Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8) % 2 ? pick(top, rr) : '#a69c8c'; }
      return pick(COL.rock, rr);
    });
    const cone = paint(jitter(new THREE.ConeGeometry(r * 0.75, Math.min(4, r * 1.2), 9, 2).rotateX(Math.PI), 0.15, 9), M4(new THREE.Vector3(0, -th - Math.min(4, r * 1.2) / 2, 0)), (n, p, rr) => pick(COL.rock, rr));
    g.add(this.dynMesh(disc, 'rock'), this.dynMesh(cone, 'rock'));
    g.position.copy(c);
    this.scene.add(g);
    const col = Collider.cyl(c.x, c.y - th / 2, c.z, r, th / 2, null, { surf: style });
    const s = {
      kind: 'spin', c, speed: o.speed ?? 0.6, g, col, ang: 0, prevAng: 0, vy: 0, moves: true,
      update(t) { this.prevAng = this.ang; this.ang = this.speed * t; const q = yawQ(this.ang); this.col.setQ(q); this.g.quaternion.copy(q); },
      carry(p) {
        const da = this.ang - this.prevAng, cs = Math.cos(da), sn = Math.sin(da);
        const x = p.x - this.c.x, z = p.z - this.c.z;
        // heading convention: positive angle turns +x toward +z
        p.x = this.c.x + x * cs - z * sn;
        p.z = this.c.z + x * sn + z * cs;
        return da;
      },
    };
    col.obj = s;
    this.space.add(col);
    this.dyn.push(s); this.spinners.push(s);
    this.P.copy(c).addScaledVector(fwd(hd), r);
    return this.piece({ kind: 'spinner', c, r, w: r * 2, d: r * 2, hd, style, top: c.y, obj: s });
  }

  // gives way 0.6 s after you land on it, comes back a few seconds later
  crumble(o = {}) {
    const w = o.w ?? 3, d = o.d ?? 3, th = 0.7, style = o.style || (this.style === 'snow' ? 'ice' : 'sand');
    const e = this.entry(o), hd = this.hd, q = yawQ(hd);
    const c = e.clone().addScaledVector(fwd(hd), d / 2);
    const cols = style === 'ice' ? COL.ice : COL.sand;
    const geo = paint(jitter(new THREE.BoxGeometry(w, th, d, 3, 1, 3), 0.08, 5, th / 2 - 0.01), M4(new THREE.Vector3(0, -th / 2, 0)), (n, p, r) => (r < 0.12 ? '#7a6248' : pick(cols, r)));
    const under = paint(jitter(new THREE.ConeGeometry(Math.min(w, d) * 0.5, 1.4, 6, 1).rotateX(Math.PI), 0.25, 4), M4(new THREE.Vector3(0, -th - 0.7, 0)), (n, p, r) => pick(cols, r * 0.7));
    const g = new THREE.Group();
    g.add(this.dynMesh(geo, style === 'ice' ? 'ice' : 'rock'), this.dynMesh(under, 'rock'));
    g.position.copy(c); g.quaternion.copy(q);
    this.scene.add(g);
    const col = Collider.box(c.x, c.y - th / 2, c.z, w / 2, th / 2, d / 2, q, { surf: style === 'ice' ? 'ice' : 'rock' });
    const k = {
      kind: 'crumble', c, g, col, state: 0, t: 0, y: 0, vy: 0,
      touch() { if (this.state === 0) { this.state = 1; this.t = 0.6; this.cracked = true; } },
      update(t, h) {
        if (this.state === 1) { // shaking
          this.t -= h;
          this.g.position.set(this.c.x + (Math.random() - 0.5) * 0.07, this.c.y, this.c.z + (Math.random() - 0.5) * 0.07);
          if (this.t <= 0) { this.state = 2; this.t = 3.2; this.col.on = false; this.fallV = 0; this.fell = true; }
        } else if (this.state === 2) { // falling, then gone
          this.t -= h;
          this.fallV += 20 * h;
          this.g.position.y -= this.fallV * h;
          if (this.t <= 0) { this.state = 3; this.g.visible = false; }
        } else if (this.state === 3) { this.state = 4; this.t = 0.5; }
        else if (this.state === 4) { // grows back
          this.t -= h;
          this.g.visible = true;
          this.g.position.copy(this.c);
          const s = 1 - Math.max(0, this.t) / 0.5;
          this.g.scale.setScalar(Math.max(0.01, s));
          if (this.t <= 0) { this.state = 0; this.col.on = true; this.g.scale.setScalar(1); }
        }
      },
      reset() { this.state = 0; this.col.on = true; this.g.visible = true; this.g.position.copy(this.c); this.g.scale.setScalar(1); },
    };
    col.obj = k;
    this.space.add(col);
    this.dyn.push(k); this.crumbles.push(k);
    this.P.copy(c).addScaledVector(fwd(hd), d / 2);
    return this.piece({ kind: 'crumble', c, w, d, hd, style, top: c.y, obj: k });
  }

  // fly agaric that throws you up. On the last piece (x, z local) or, with o.gap, as its own stop.
  pad(o = {}) {
    let c;
    if (o.gap !== undefined || o.rise !== undefined) {
      const e = this.entry(o), r0 = 1.6;
      c = e.clone().addScaledVector(fwd(this.hd), r0);
      this.disc(c, r0, 1.2, this.style, {});
      this.P.copy(c).addScaledVector(fwd(this.hd), r0);
      this.piece({ kind: 'pillar', c: c.clone(), r: r0, w: r0 * 2, d: r0 * 2, hd: this.hd, style: this.style, top: c.y });
    } else c = this.local(o.x || 0, 0, o.z || 0);
    const r = o.r ?? 0.95, power = o.power ?? 17.5;
    const g = new THREE.Group();
    const cap = paint(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), M4(new THREE.Vector3(0, 0.4, 0)), (n, p, rr) => (rr < 0.16 && n.y > 0.2 ? '#fff6ee' : '#d9271c'));
    const stem = paint(new THREE.CylinderGeometry(r * 0.32, r * 0.42, 0.45, 10), M4(new THREE.Vector3(0, 0.2, 0)), () => '#f1e8d6');
    g.add(this.dynMesh(cap, 'soft'), this.dynMesh(stem, 'soft'));
    g.position.copy(c);
    this.scene.add(g);
    const top = 0.4 + r * 0.62;
    const col = Collider.cyl(c.x, c.y + top / 2, c.z, r * 0.92, top / 2, null, { surf: 'bounce' });
    const p = {
      kind: 'pad', power, g, col, sq: 0, vy: 0,
      hit() { this.sq = 1; },
      update(t, h) { this.sq = Math.max(0, this.sq - h * 4); const s = Math.sin(this.sq * Math.PI) * 0.35; this.g.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6); },
    };
    col.obj = p;
    this.space.add(col);
    this.dyn.push(p); this.pads.push(p);
    return this;
  }

  // rotating log on the last piece; knocks you off
  sweeper(o = {}) {
    const len = o.len ?? (this.last.w || 6) * 0.95, speed = o.speed ?? 1.4, y = o.y ?? 0.65;
    const c = this.local(o.x || 0, 0, o.z || 0);
    const post = new THREE.Group();
    const logGeo = paint(new THREE.CylinderGeometry(0.22, 0.22, len, 10).rotateZ(Math.PI / 2), null, (n, p, r) => (Math.abs(p.x) > len / 2 - 0.05 ? '#d9b383' : pick(COL.wood, r)));
    const stripe = paint(new THREE.CylinderGeometry(0.235, 0.235, 0.3, 10).rotateZ(Math.PI / 2), null, () => '#d42a1f');
    const log = this.dynMesh(logGeo, 'wood');
    log.position.y = y;
    for (const s of [-1, 1]) { const st = this.dynMesh(stripe, 'wood'); st.position.set(s * len * 0.32, 0, 0); log.add(st); }
    post.add(log);
    post.position.copy(c);
    this.scene.add(post);
    this.addStatic('wood', new THREE.CylinderGeometry(0.2, 0.26, y + 0.35, 10), M4(c.clone().add(new THREE.Vector3(0, (y + 0.35) / 2, 0))), () => COL.woodDark);
    this.space.add(Collider.cyl(c.x, c.y + (y + 0.35) / 2, c.z, 0.24, (y + 0.35) / 2, null, { surf: 'wood' })).noCam = true;
    const col = Collider.box(c.x, c.y + y, c.z, len / 2, 0.24, 0.24, null, { hazard: true, solid: false });
    const s = {
      kind: 'sweep', c, g: post, col, speed, ang: o.phase || 0, len,
      update(t) { this.ang = (o.phase || 0) + this.speed * t; const q = yawQ(this.ang); this.col.setQ(q); this.g.quaternion.copy(q); },
    };
    col.obj = s;
    this.space.add(col);
    this.hazards.push(col);
    this.dyn.push(s); this.sweepers.push(s);
    return this;
  }

  // row of spikes across the last piece at local z
  spikes(o = {}) {
    const w = o.w ?? (this.last.w || 4) - 0.4, dd = o.d ?? 0.9;
    const c = this.local(o.x || 0, 0, o.z || 0), q = yawQ(this.last.hd);
    const n = Math.max(2, Math.round(w / 0.42)), rows = Math.max(1, Math.round(dd / 0.42));
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const lp = new THREE.Vector3(-w / 2 + (i + 0.5) * (w / n), 0.22, -dd / 2 + (j + 0.5) * (dd / rows)).applyQuaternion(q).add(c);
      this.addStatic('metal', new THREE.ConeGeometry(0.17, 0.48, 6), M4(lp), (nn, p, r) => (p.y > c.y + 0.33 ? '#e6eaee' : '#7d848d'));
    }
    this.addStatic('rock', new THREE.BoxGeometry(w + 0.1, 0.06, dd + 0.1), M4(c.clone().add(new THREE.Vector3(0, 0.03, 0)), q), () => '#4b4f56');
    const col = Collider.box(c.x, c.y + 0.25, c.z, w / 2, 0.25, dd / 2, q, { hazard: true, solid: false });
    this.space.add(col);
    this.hazards.push(col);
    return this;
  }

  // beetle walking up and down the last piece (along its path axis)
  beetle(o = {}) {
    const span = o.span ?? Math.max(1, (this.last.d || 4) / 2 - 0.8), x = o.x || 0;
    const a = this.local(x, 0, o.z0 ?? -span), b = this.local(x, 0, o.z1 ?? span);
    if (o.across) { a.copy(this.local(-span, 0, o.z || 0)); b.copy(this.local(span, 0, o.z || 0)); }
    const g = this.beetleModel();
    this.scene.add(g);
    const bt = { kind: 'beetle', a, b, g, pos: a.clone(), speed: o.speed ?? 1.6, t: Math.random(), alive: true, dead: 0, phase: 0, base: this.last };
    bt.len = a.distanceTo(b);
    this.beetles.push(bt);
    return this;
  }

  // updraft from the last piece: a column you can ride up
  wind(o = {}) {
    const c = this.local(o.x || 0, 0, o.z || 0), r = o.r ?? 1.4, height = o.height ?? 10;
    const n = this.Q.low ? 40 : 90;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2, rr = Math.sqrt(this.rnd()) * r;
      pos[i * 3] = c.x + Math.cos(a) * rr; pos[i * 3 + 1] = c.y + this.rnd() * height; pos[i * 3 + 2] = c.z + Math.sin(a) * rr;
      seed[i] = this.rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, this.mats.windPts);
    pts.frustumCulled = false;
    this.scene.add(pts);
    // stone ring at the bottom
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const sp = c.clone().add(new THREE.Vector3(Math.cos(a) * (r + 0.25), 0.12, Math.sin(a) * (r + 0.25)));
      this.addStatic('rock', jitter(new THREE.DodecahedronGeometry(0.28, 0), 0.3, i), M4(sp), (nn, p, rr) => pick(COL.rock, rr));
    }
    const wd = { kind: 'wind', c, r, height, pts, seed, n,
      update(t, h) {
        const P = this.pts.geometry.attributes.position;
        for (let i = 0; i < this.n; i++) {
          let y = P.getY(i) + (5 + this.seed[i] * 6) * h;
          if (y > this.c.y + this.height) y -= this.height;
          P.setY(i, y);
        }
        P.needsUpdate = true;
      } };
    this.winds.push(wd); this.dyn.push(wd);
    this.grow(c.clone().add(new THREE.Vector3(0, height, 0)));
    return this;
  }

  // ---------- items ----------
  gem(x, y, z, base) { this.gems.push({ p: this.local(x, y, z, base), taken: false }); return this; }

  // crystals on the jump to the last piece: a gentle arc from the previous exit
  trail(n = 3, h = 1.4) {
    const a = this.last.from, b = this.last.entry;
    for (let i = 1; i <= n; i++) {
      const k = i / (n + 1), p = a.clone().lerp(b, k);
      p.y += 0.9 + Math.sin(k * Math.PI) * h;
      this.gems.push({ p, taken: false });
    }
    return this;
  }

  // crystals in a line along the last piece
  row(n = 3, o = {}) {
    const L = this.last, len = (L.d || 4) - 1.2, x = o.x || 0;
    for (let i = 0; i < n; i++) {
      const z = n === 1 ? 0 : -len / 2 + (len * i) / (n - 1);
      let y = 0.9;
      if (L.kind === 'ramp') y += (z / (L.d || 1)) * (L.up ?? 0);
      this.gems.push({ p: this.local(x, y, z), taken: false, obj: L.obj?.kind === 'mover' ? L.obj : null, off: null });
    }
    return this;
  }

  ring(n = 6, rad = 1.4, y = 0.9) {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.gems.push({ p: this.local(Math.cos(a) * rad, y, Math.sin(a) * rad), taken: false }); }
    return this;
  }

  edel(x = 0, y = 0, z = 0) {
    this.edels.push({ p: this.local(x, y + 0.75, z), taken: false, idx: this.edels.length });
    return this;
  }

  cp(x = 0, z = 0) {
    const p = this.local(x, 0, z);
    this.cps.push({ p, yaw: this.last.hd, active: false, idx: this.cps.length });
    return this;
  }

  goal(x = 0, z = 0) { this.goalP = this.local(x, 0, z); this.goalYaw = this.last.hd; return this; }

  hint(key, r) { this.hints.push({ p: this.last.c.clone(), r: r ?? Math.max(3, (this.last.w || 4) * 0.8, (this.last.d || 4) * 0.7), key }); return this; }

  spawn(x = 0, z = 0) { this.spawnP = this.local(x, 0, z); this.spawnYaw = this.last.hd; return this; }

  // ---------- decoration ----------
  trees(n = 2, o = {}) {
    const L = this.last;
    for (let i = 0; i < n; i++) {
      let x, z;
      if (L.kind === 'pillar') {
        const a = this.rnd() * Math.PI * 2, k = o.rmin !== undefined ? o.rmin + this.rnd() * ((o.rmax ?? o.rmin) - o.rmin) : 0.62;
        x = Math.cos(a) * L.r * k; z = Math.sin(a) * L.r * k;
      }
      else {
        const side = this.rnd() < 0.5 ? -1 : 1;
        x = side * (L.w / 2 - 0.7 - this.rnd() * Math.max(0, L.w / 2 - 2.6));
        z = (this.rnd() - 0.5) * (L.d - 1.4);
      }
      if (o.x !== undefined) { x = o.x; z = o.z ?? 0; }
      const p = this.local(x, 0, z), s = (o.s ?? 1) * (0.8 + this.rnd() * 0.55);
      // keep clear: [x, z, radius] in world space (the start and the first camera view)
      if (o.avoid && o.avoid.some(([ax, az, ar]) => Math.hypot(p.x - ax, p.z - az) < ar)) continue;
      this.treeList.push({ p, s, rot: this.rnd() * 6.28, snow: this.style === 'snow' || this.def.snowTrees });
      this.space.add(Collider.cyl(p.x, p.y + 1.1 * s, p.z, 0.24 * s, 1.1 * s, null, { surf: 'wood' })).noCam = true;
    }
    return this;
  }

  boulders(n = 2) {
    const L = this.last;
    for (let i = 0; i < n; i++) {
      const side = this.rnd() < 0.5 ? -1 : 1;
      const x = side * ((L.w || 4) / 2 - 0.5), z = (this.rnd() - 0.5) * ((L.d || 4) - 1);
      this.rocksDecor.push({ p: this.local(x, 0.1, z), s: 0.35 + this.rnd() * 0.5, rot: this.rnd() * 6.28 });
    }
    return this;
  }

  // ---------- geometry helpers ----------
  topColor(style) { return { grass: COL.grass, snow: COL.snow, ice: COL.ice, stone: COL.stone, rock: COL.rock, wood: COL.wood, sand: COL.sand, hay: COL.hay, cloud: COL.cloud }[style] || COL.grass; }
  sideColor(style, depth, r) {
    if (style === 'ice') return pick(COL.ice, r);
    if (style === 'hay') return pick(COL.haySide, r);
    if (style === 'cloud') return pick(COL.cloudLow, r);
    if (style === 'wood') return pick(COL.wood, r);
    if (style === 'grass' && depth > -0.45) return COL.dirt;
    if (style === 'snow' && depth > -0.3) return pick(COL.snow, r);
    return pick(COL.rock, r);
  }

  addStatic(key, geo, m, painter) { const g = paint(geo, m, painter); if (!this.buckets.has(key)) this.buckets.set(key, []); this.buckets.get(key).push(g); }

  dynMesh(geo, key) {
    const m = new THREE.Mesh(geo, this.mats[key]);
    m.castShadow = this.Q.shadows;
    m.receiveShadow = this.Q.shadows;
    this.meshes.push(m);
    return m;
  }

  // a static box platform with lip, body and the rock underneath
  slab(c, w, d, th, q, style, o) {
    const top = this.topColor(style);
    if (style === 'hay') {
      // a straw bale with two strings around it
      this.space.add(Collider.box(c.x, c.y - th / 2, c.z, w / 2, th / 2, d / 2, q, { surf: 'wood' }));
      const bc = c.clone(); bc.y -= th / 2;
      this.addStatic('soft', jitter(new THREE.BoxGeometry(w, th, d, Math.ceil(w / 0.6), 3, Math.ceil(d / 0.6)), 0.04, c.x - c.z, th / 2 - 0.01), M4(bc, q), (n, p, r) => (n.y > 0.5 ? pick(COL.hay, r) : pick(COL.haySide, r)));
      for (const s of [-0.3, 0.3]) this.addStatic('wood', new THREE.BoxGeometry(w + 0.04, th + 0.04, 0.07), M4(bc.clone().add(new THREE.Vector3(0, 0, s * d).applyQuaternion(q)), q), () => '#8f6a3c');
      return;
    }
    if (style === 'cloud') {
      this.space.add(Collider.box(c.x, c.y - th / 2, c.z, w / 2, th / 2, d / 2, q, { surf: 'snow' }));
      this.puffs(c, Math.max(w, d) / 2, th);
      return;
    }
    this.space.add(Collider.box(c.x, c.y - th / 2, c.z, w / 2, th / 2, d / 2, q, { surf: style }));
    const bc = c.clone(); bc.y -= th / 2;
    this.addStatic(style === 'ice' ? 'ice' : 'rock', jitter(new THREE.BoxGeometry(w, th, d, Math.ceil(w / 1.5), 2, Math.ceil(d / 1.5)), 0.05, c.x + c.z, th / 2 - 0.01), M4(bc, q), (n, p, r) => (n.y > 0.5 ? pick(top, r) : this.sideColor(style, p.y - c.y, r)));
    if (style !== 'ice' && style !== 'wood') {
      const lc = c.clone(); lc.y -= 0.1;
      this.addStatic(style === 'grass' || style === 'snow' ? 'soft' : 'rock', new THREE.BoxGeometry(w + 0.18, 0.24, d + 0.18, Math.max(1, Math.round(w)), 1, Math.max(1, Math.round(d))), M4(lc, q), (n, p, r) => pick(top, r));
      if (style === 'grass') this.flowersOn(c, w, d, q);
    }
    if (o.under !== 0) {
      const depth = o.under ?? clamp(Math.min(w, d) * 0.9, 1.6, 7);
      const cone = new THREE.CylinderGeometry(0.45, 0.05, 1, 7, 3).scale(w * 0.85, depth, d * 0.85);
      const cc = c.clone(); cc.y -= th + depth / 2 - 0.05;
      this.addStatic(style === 'ice' ? 'ice' : 'rock', jitter(cone, 0.28, c.x * 0.3 + c.z), M4(cc, q), (n, p, r) => (style === 'ice' ? pick(COL.ice, r) : pick(COL.rock, r)));
      this.grow(cc.clone().add(new THREE.Vector3(0, -depth / 2, 0)));
    }
  }

  disc(c, r, th, style, o) {
    const top = this.topColor(style);
    this.space.add(Collider.cyl(c.x, c.y - th / 2, c.z, r, th / 2, null, { surf: style }));
    const bc = c.clone(); bc.y -= th / 2;
    this.addStatic(style === 'ice' ? 'ice' : 'rock', jitter(new THREE.CylinderGeometry(r, r * 0.97, th, 14, 2), 0.04, c.x, th / 2 - 0.01), M4(bc), (n, p, rr) => (n.y > 0.5 ? pick(top, rr) : this.sideColor(style, p.y - c.y, rr)));
    if (style !== 'ice' && style !== 'wood') {
      const lc = c.clone(); lc.y -= 0.1;
      this.addStatic(style === 'grass' || style === 'snow' ? 'soft' : 'rock', new THREE.CylinderGeometry(r + 0.09, r + 0.09, 0.24, 18), M4(lc), (n, p, rr) => pick(top, rr));
      if (style === 'grass') this.flowersOn(c, r * 1.4, r * 1.4, new THREE.Quaternion());
    }
    if (o.under !== 0) {
      const depth = o.under ?? clamp(r * 2.2, 2, 9);
      const cone = new THREE.ConeGeometry(r * 0.88, depth, 9, 3).rotateX(Math.PI);
      const cc = c.clone(); cc.y -= th + depth / 2 - 0.05;
      this.addStatic('rock', jitter(cone, 0.22, c.z), M4(cc), (n, p, rr) => pick(COL.rock, rr));
      this.grow(cc.clone().add(new THREE.Vector3(0, -depth / 2, 0)));
    }
  }

  // white puffs around a flat top, a few more hanging below
  puffs(c, r, th) {
    const n = Math.max(7, Math.round(r * 4));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.rnd() * 0.3, rr = r * (0.82 + this.rnd() * 0.12), s = 0.55 + this.rnd() * 0.5;
      const p = c.clone().add(new THREE.Vector3(Math.cos(a) * rr, -th * 0.45 + this.rnd() * 0.2, Math.sin(a) * rr));
      this.addStatic('soft', new THREE.IcosahedronGeometry(s, 1), M4(p), (nn, pp, q) => (nn.y < -0.3 ? pick(COL.cloudLow, q) : pick(COL.cloud, q)));
    }
    this.addStatic('soft', new THREE.CylinderGeometry(r * 0.92, r * 0.8, th, 18, 1), M4(c.clone().add(new THREE.Vector3(0, -th / 2 - 0.02, 0))), (nn, pp, q) => pick(COL.cloud, q));
    for (let i = 0; i < 4; i++) {
      const a = this.rnd() * Math.PI * 2, rr = this.rnd() * r * 0.5, s = r * (0.3 + this.rnd() * 0.25);
      const p = c.clone().add(new THREE.Vector3(Math.cos(a) * rr, -th - s * 0.4, Math.sin(a) * rr));
      this.addStatic('soft', new THREE.IcosahedronGeometry(s, 1).scale(1.3, 0.7, 1.3), M4(p), (nn, pp, q) => pick(COL.cloudLow, q));
    }
    this.grow(c.clone().add(new THREE.Vector3(0, -th - r * 0.6, 0)), r);
  }

  raft(w, d, th, style) {
    const g = new THREE.Group();
    const top = style === 'ice' ? COL.ice : COL.wood;
    const body = paint(new THREE.BoxGeometry(w, th, d, Math.max(1, Math.round(w / 0.5)), 1, 1), M4(new THREE.Vector3(0, -th / 2, 0)), (n, p, r) => (style === 'ice' ? pick(COL.ice, r) : n.y > 0.5 ? (Math.floor((p.x + w / 2) / 0.5) % 2 ? COL.wood[0] : COL.wood[1]) : COL.woodDark));
    g.add(this.dynMesh(body, style === 'ice' ? 'ice' : 'wood'));
    if (style !== 'ice') {
      for (const s of [-1, 1]) {
        const beam = paint(new THREE.BoxGeometry(w + 0.1, 0.16, 0.22), M4(new THREE.Vector3(0, -th + 0.02, s * (d / 2 - 0.3))), () => COL.woodDark);
        g.add(this.dynMesh(beam, 'wood'));
      }
      // small glowing stone under it: the thing that keeps it in the air
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), this.mats.glow);
      gem.position.y = -th - 0.3;
      g.add(gem);
    }
    this.scene.add(g);
    return g;
  }

  flowersOn(c, w, d, q) {
    const n = Math.floor((w * d) / 5);
    for (let i = 0; i < n; i++) {
      const p = new THREE.Vector3((this.rnd() - 0.5) * (w - 0.6), 0.04, (this.rnd() - 0.5) * (d - 0.6)).applyQuaternion(q).add(c);
      this.flowers.push({ p, c: this.rnd() });
    }
  }

  beetleModel() {
    const g = new THREE.Group();
    const shell = paint(new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1.2), M4(new THREE.Vector3(0, 0.22, 0)), (n, p, r) => (Math.abs(p.x) < 0.03 ? '#1b2440' : n.y > 0.85 && r < 0.2 ? '#7ea0ff' : '#2f4fb8'));
    const belly = paint(new THREE.CylinderGeometry(0.4, 0.36, 0.14, 12).scale(1, 1, 1.2), M4(new THREE.Vector3(0, 0.2, 0)), () => '#22262e');
    const head = paint(new THREE.SphereGeometry(0.2, 12, 8), M4(new THREE.Vector3(0, 0.26, -0.5)), () => '#22262e');
    g.add(this.dynMesh(shell, 'shiny'), this.dynMesh(belly, 'soft'), this.dynMesh(head, 'soft'));
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), this.mats.eyeWhite);
      eye.position.set(0.09 * s, 0.34, -0.62);
      const pup = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 4), this.mats.eyeBlack);
      pup.position.set(0, 0, -0.045);
      eye.add(pup);
      g.add(eye);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 5), this.mats.dark);
      horn.position.set(0.12 * s, 0.4, -0.58); horn.rotation.set(-0.6, 0, s * 0.4);
      g.add(horn);
    }
    g.userData.legs = [];
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1, k = i % 3;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05).translate(0.16 * s, 0, 0), this.mats.dark);
      leg.position.set(0.3 * s, 0.12, -0.25 + k * 0.25);
      leg.rotation.z = -0.5 * s;
      g.add(leg);
      g.userData.legs.push({ leg, s, k });
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = this.Q.shadows; });
    return g;
  }

  flush() {
    for (const [key, list] of this.buckets) {
      const geo = mergeGeometries(list);
      for (const g of list) g.dispose();
      const m = new THREE.Mesh(geo, this.mats[key]);
      m.castShadow = this.Q.shadows;
      m.receiveShadow = this.Q.shadows;
      this.scene.add(m);
      this.meshes.push(m);
    }
    this.buckets.clear();
  }

  buildInstanced() {
    const Q = this.Q, mats = this.mats, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
    const inst = (geo, mat, list, place, shadow = true) => {
      if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => { place(it, m4); im.setMatrixAt(i, m4); });
      im.castShadow = shadow && Q.shadows;
      im.receiveShadow = Q.shadows;
      this.scene.add(im);
      this.meshes.push(im);
      return im;
    };
    // pines: trunk and three layers of needles, snowy tips in winter
    const foliage = (snow) => mergeGeometries([0, 1, 2].map((i) => paint(new THREE.ConeGeometry(1.05 - i * 0.25, 1.25, 8, 1), M4(new THREE.Vector3(0, 1.3 + i * 0.72, 0)), (n, p, r) => (snow && p.y > 1.75 + i * 0.72 ? '#f2f6fa' : pick(['#2f6b3a', '#38784a', '#2a5f35'], r)))));
    const trunk = paint(new THREE.CylinderGeometry(0.13, 0.2, 1.1, 6), M4(new THREE.Vector3(0, 0.55, 0)), () => '#6b4a2e');
    const place = (it, m) => m.compose(it.p, q.setFromEuler(e.set(0, it.rot, 0)), s.setScalar(it.s));
    inst(trunk, mats.soft, this.treeList, place);
    inst(foliage(false), mats.soft, this.treeList.filter((t) => !t.snow), place);
    inst(foliage(true), mats.soft, this.treeList.filter((t) => t.snow), place);
    inst(paint(jitter(new THREE.DodecahedronGeometry(1, 0), 0.25, 2), null, (n, p, r) => pick(COL.rock, r)), mats.rock, this.rocksDecor, (it, m) => m.compose(it.p, q.setFromEuler(e.set(it.rot, it.rot * 2, 0)), s.setScalar(it.s)));
    // flowers: a stalk and a coloured head
    if (this.flowers.length && !Q.low) {
      const fp = (it, m) => m.compose(it.p, q.identity(), s.setScalar(0.8 + it.c * 0.6));
      inst(paint(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 3), M4(new THREE.Vector3(0, 0.11, 0)), () => '#4f8a35'), mats.soft, this.flowers, fp, false);
      const im = inst(paint(new THREE.IcosahedronGeometry(0.055, 0), M4(new THREE.Vector3(0, 0.24, 0)), () => '#ffffff'), mats.flower, this.flowers, fp, false);
      const pal = ['#ffffff', '#ffd23f', '#b78cff', '#5aa9ff', '#ff7aa8'].map((x) => new THREE.Color(x));
      this.flowers.forEach((f, i) => im.setColorAt(i, pal[Math.floor(f.c * pal.length) % pal.length]));
    }
  }

  // ---------- runtime ----------
  update(t, h) {
    this.t = t;
    for (const o of this.dyn) o.update(t, h);
  }

  // beetles walk (per frame)
  animate(dt, time) {
    for (const b of this.beetles) {
      if (!b.alive) {
        if (b.dead > 0) { b.dead -= dt; b.g.scale.set(1.3, Math.max(0.05, b.dead * 0.5), 1.3); if (b.dead <= 0) b.g.visible = false; }
        continue;
      }
      b.t += (dt * b.speed) / Math.max(0.5, b.len);
      const k = (1 - Math.cos(b.t * Math.PI)) / 2;
      b.pos.lerpVectors(b.a, b.b, k);
      const dirSign = Math.sin(b.t * Math.PI) >= 0 ? 1 : -1;
      const dx = (b.b.x - b.a.x) * dirSign, dz = (b.b.z - b.a.z) * dirSign;
      b.g.position.copy(b.pos);
      b.g.rotation.y = -Math.atan2(dx, -dz);
      b.phase += dt * 14;
      for (const L of b.g.userData.legs) L.leg.rotation.y = Math.sin(b.phase + L.k * 2 + (L.s > 0 ? 1 : 0)) * 0.4;
    }
  }

  resetDynamic() {
    for (const k of this.crumbles) k.reset();
  }

  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    for (const w of this.winds) w.pts.geometry.dispose();
  }
}

// ---------- shared materials of all levels ----------
export function makeMaterials(Q) {
  const std = (o) => (Q.low ? new THREE.MeshLambertMaterial({ vertexColors: true, ...o.lam }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, ...o.std }));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  return {
    soft: std({ std: {}, lam: {} }),
    rock: std({ std: { flatShading: true }, lam: { flatShading: true } }),
    ice: std({ std: { roughness: 0.18, metalness: 0.05 }, lam: {} }),
    wood: std({ std: { roughness: 0.8 }, lam: {} }),
    metal: std({ std: { roughness: 0.35, metalness: 0.7 }, lam: {} }),
    shiny: std({ std: { roughness: 0.25, metalness: 0.2 }, lam: {} }),
    flower: Q.low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fe8ff').multiplyScalar(Q.bloom ? 2.2 : 1) }),
    eyeWhite: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    eyeBlack: new THREE.MeshBasicMaterial({ color: '#111111' }),
    dark: new THREE.MeshLambertMaterial({ color: '#1d2028' }),
    windPts: new THREE.PointsMaterial({ size: 0.16, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, color: '#ffffff', opacity: 0.75 }),
  };
}

// Hero against hazards, beetles, wind and the things to collect. Returns nothing; pushes
// events onto hero.events.
const _hit = {}, _c = new THREE.Vector3();
export function interact(level, hero, h) {
  const ev = hero.events, p = hero.pos;
  // hazards
  if (hero.inv <= 0) {
    for (const col of level.hazards) {
      if (!col.on) continue;
      _c.set(p.x, p.y + HERO.h1, p.z);
      let hit = sphereHit(col, _c, HERO.r1 * 0.9, _hit);
      if (!hit) { _c.y = p.y + HERO.h2; hit = sphereHit(col, _c, HERO.r2 * 0.9, _hit); }
      if (hit) {
        const o = col.obj;
        if (o && o.kind === 'sweep') {
          // pushed along the log's direction of travel
          const dx = p.x - o.c.x, dz = p.z - o.c.z, sgn = Math.sign(o.speed) || 1;
          hero.knock(p.x - (-dz) * sgn, p.z - dx * sgn, 9);
        } else hero.knock(p.x - _hit.nx, p.z - _hit.nz, 5);
        ev.push({ type: 'hurt' });
        break;
      }
    }
  }
  // beetles: from above you squash them, from the side they bite
  for (const b of level.beetles) {
    if (!b.alive) continue;
    const dx = p.x - b.pos.x, dz = p.z - b.pos.z, dy = p.y - b.pos.y;
    if (dx * dx + dz * dz > 1.3 * 1.3 || dy > 1.2 || dy < -1.1) continue;
    if (hero.vel.y < -0.5 && dy > 0.25) {
      b.alive = false; b.dead = 1.2;
      hero.vel.y = 12.5; hero.grounded = false; hero.canDouble = true; hero.jumping = false; hero.canDash = true;
      ev.push({ type: 'stomp', p: b.pos.clone() });
    } else if (hero.inv <= 0) {
      hero.knock(b.pos.x, b.pos.z, 7);
      ev.push({ type: 'hurt' });
    }
  }
  // updrafts
  for (const w of level.winds) {
    const dx = p.x - w.c.x, dz = p.z - w.c.z;
    if (dx * dx + dz * dz < w.r * w.r && p.y > w.c.y - 0.5 && p.y < w.c.y + w.height) {
      hero.vel.y = Math.min(9.5, hero.vel.y + 62 * h);
      if (hero.vel.y > 0) { hero.canDouble = true; hero.canDash = true; }
      hero.inWind = true;
    }
  }
  // crumbling ground
  const g = hero.grounded && hero.ground?.obj;
  if (g && g.kind === 'crumble') g.touch();
}

// pickups, checkpoints, goal and hints (once per frame)
export function collect(level, hero, state) {
  const ev = hero.events, p = hero.pos, cy = p.y + 0.7;
  for (const gm of level.gems) {
    if (gm.taken) continue;
    const dx = gm.p.x - p.x, dy = gm.p.y - cy, dz = gm.p.z - p.z;
    if (dx * dx + dy * dy + dz * dz < 1.0) { gm.taken = true; ev.push({ type: 'gem', p: gm.p }); }
  }
  for (const e of level.edels) {
    if (e.taken) continue;
    const dx = e.p.x - p.x, dy = e.p.y - cy, dz = e.p.z - p.z;
    if (dx * dx + dy * dy + dz * dz < 1.3) { e.taken = true; ev.push({ type: 'edel', p: e.p, idx: e.idx }); }
  }
  for (const c of level.cps) {
    if (c.active) continue;
    const dx = c.p.x - p.x, dz = c.p.z - p.z;
    if (dx * dx + dz * dz < 2.2 * 2.2 && Math.abs(p.y - c.p.y) < 2.5) {
      for (const o of level.cps) if (o.idx < c.idx) o.active = true;
      c.active = true;
      state.cp = c;
      ev.push({ type: 'cp', cp: c });
    }
  }
  if (level.goalP && !state.done) {
    const dx = level.goalP.x - p.x, dz = level.goalP.z - p.z;
    if (dx * dx + dz * dz < 2.1 * 2.1 && Math.abs(p.y - level.goalP.y) < 2.5) ev.push({ type: 'goal' });
  }
  let hint = null;
  for (const hi of level.hints) {
    const dx = hi.p.x - p.x, dz = hi.p.z - p.z;
    if (dx * dx + dz * dz < hi.r * hi.r && Math.abs(p.y - hi.p.y) < 3) { hint = hi.key; break; }
  }
  state.hint = hint;
}
