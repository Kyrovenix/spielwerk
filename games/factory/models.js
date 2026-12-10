// 3D models of Factory Tycoon, built from simple shapes into merged geometries: one static
// part per material plus moving parts (fans, rollers, pistons, rotors, arms). Every building
// type is drawn with a few instanced meshes, however many of them stand on the map.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const MAT_KINDS = ['paint', 'metal', 'gloss', 'glow'];

export function makeMaterials(env) {
  const m = {
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.05 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.72, envMapIntensity: 1.1 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.35, envMapIntensity: 1.4 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  if (env) for (const k of ['paint', 'metal', 'gloss']) m[k].envMap = env;
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color();

function tint(geo, color) {
  _c.set(color);
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// Model builder. Positions in tiles; y is the bottom of a shape unless noted.
export class MB {
  constructor() {
    this.groups = [{ anim: null, lists: { paint: [], metal: [], gloss: [], glow: [] } }];
    this.cur = this.groups[0];
    this.emit = [];
  }
  add(geo, o) {
    // all pieces non-indexed, so shapes of any kind merge into one geometry
    if (geo.index) { const g2 = geo.toNonIndexed(); geo.dispose(); geo = g2; }
    geo.deleteAttribute('uv');
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx || 1, o.sy || 1, o.sz || 1));
    geo.applyMatrix4(_m);
    tint(geo, o.c || '#888');
    this.cur.lists[o.m || 'paint'].push(geo);
    return this;
  }
  box(w, h, d, x, y, z, c, m = 'paint', o = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (!o.center) g.translate(0, h / 2, 0);
    return this.add(g, { ...o, x, y, z, c, m });
  }
  // vertical cylinder standing on y; axis 'x' / 'z' lies on its side, centred on y
  cyl(r, h, x, y, z, c, m = 'paint', o = {}) {
    const g = new THREE.CylinderGeometry(o.rt ?? r, r, h, o.seg || 14, 1, !!o.open);
    if (!o.axis || o.axis === 'y') { if (!o.center) g.translate(0, h / 2, 0); }
    else if (o.axis === 'x') g.rotateZ(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    return this.add(g, { ...o, x, y, z, c, m });
  }
  sphere(r, x, y, z, c, m = 'paint', o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg || 12, o.seg2 || 8), { ...o, x, y, z, c, m });
  }
  torus(r, t, x, y, z, c, m = 'paint', o = {}) {
    return this.add(new THREE.TorusGeometry(r, t, o.seg2 || 6, o.seg || 16, o.arc || Math.PI * 2), { ...o, x, y, z, c, m });
  }
  cone(r, h, x, y, z, c, m = 'paint', o = {}) {
    const g = new THREE.ConeGeometry(r, h, o.seg || 10);
    g.translate(0, h / 2, 0);
    return this.add(g, { ...o, x, y, z, c, m });
  }
  ico(r, x, y, z, c, m = 'paint', o = {}) {
    return this.add(new THREE.IcosahedronGeometry(r, o.detail || 0), { ...o, x, y, z, c, m });
  }
  lathe(pts, x, y, z, c, m = 'paint', o = {}) {
    return this.add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), o.seg || 18), { ...o, x, y, z, c, m });
  }
  // moving part: spec { type, axis, speed, amp, pivot }
  anim(spec, fn) {
    const g = { anim: { pivot: [0, 0, 0], speed: 1, ...spec }, lists: { paint: [], metal: [], gloss: [], glow: [] } };
    this.groups.push(g);
    const prev = this.cur;
    this.cur = g;
    fn(this);
    this.cur = prev;
    return this;
  }
  // smoke or steam source: [x, y, z, kind]
  smoke(x, y, z, kind = 'smoke') { this.emit.push([x, y, z, kind]); return this; }
  build() {
    const parts = [];
    for (const g of this.groups) {
      const geos = {};
      let any = false;
      for (const k of MAT_KINDS) {
        const l = g.lists[k];
        if (!l.length) continue;
        geos[k] = l.length === 1 ? l[0] : mergeGeometries(l, false);
        for (const x of l) if (x !== geos[k]) x.dispose();
        any = true;
      }
      if (any) parts.push({ anim: g.anim, geos });
    }
    return { parts, emit: this.emit };
  }
}

// ---------- palette ----------
const C = {
  yellow: '#f2b632', orange: '#e8772e', blue: '#3d6fb6', teal: '#2f9c95', red: '#c8463a', green: '#4c9a52',
  white: '#e9edf1', grey: '#8d96a0', dark: '#353b43', black: '#1f2328', concrete: '#aaa59b', slab: '#8f8b83',
  brick: '#9b4a36', wood: '#8b5a34', plank: '#b98b55', roof: '#6b2f25', steel: '#b8c0c8', copper: '#d9824a',
  rust: '#9a5536', glass: '#22384f', glowO: '#ffb347', glowR: '#ff5a2a', glowG: '#59ff8a', glowB: '#5ac8ff', glowY: '#ffe066',
  purple: '#7d5bd0', pink: '#d65b8a',
};

// concrete slab with a hazard stripe at the output side
function base(b, s, h = 0.12, color = C.slab) {
  b.box(s - 0.08, h, s - 0.08, 0, 0, 0, color);
  return h;
}
// output chute at the front (+z); x offset of the port cell
function chute(b, s, ox = 0, y = 0.25) {
  const z = s / 2 - 0.12;
  b.box(0.5, 0.06, 0.32, ox, y, z, C.dark, 'metal');
  b.box(0.06, 0.16, 0.32, ox - 0.25, y, z, C.yellow);
  b.box(0.06, 0.16, 0.32, ox + 0.25, y, z, C.yellow);
  b.box(0.36, 0.05, 0.05, ox, y + 0.02, s / 2 - 0.02, C.glowY, 'glow');
}
const portX = (s) => (s === 2 ? 0.5 : s === 4 ? 0.5 : 0);
// green rails along every side where goods can go in; the cell of the output stays free
function inputs(b, s, all = false) {
  const c = '#3fd18b', e = s / 2 - 0.05, len = s - 0.24;
  b.box(len, 0.16, 0.07, 0, 0, -e, c);
  b.box(0.07, 0.16, len, -e, 0, 0, c);
  b.box(0.07, 0.16, len, e, 0, 0, c);
  if (all) { b.box(len, 0.16, 0.07, 0, 0, e, c); return; }
  const port = s >> 1;
  for (let i = 0; i < s; i++) if (i !== port) b.box(0.76, 0.16, 0.07, -s / 2 + i + 0.5, 0, e, c);
}

// ---------- buildings ----------
// All built facing +z (south) at rotation 0, centred on the origin. 1×1 pieces face -z.
const BUILDERS = {
  holzfaeller(b) {
    const s = 2; base(b, s, 0.1, '#7d6a4d');
    // hut
    b.box(1.05, 0.75, 0.9, -0.35, 0.1, -0.3, C.wood);
    for (let i = 0; i < 5; i++) b.box(1.07, 0.03, 0.92, -0.35, 0.16 + i * 0.14, -0.3, '#6e4628');
    b.box(1.2, 0.07, 0.62, -0.35, 0.85, -0.52, C.roof, 'paint', { rx: 0.55 });
    b.box(1.2, 0.07, 0.62, -0.35, 0.85, -0.08, C.roof, 'paint', { rx: -0.55 });
    b.box(0.22, 0.4, 0.04, -0.2, 0.1, 0.16, '#4a2e18');
    b.box(0.2, 0.18, 0.03, -0.6, 0.42, 0.16, C.glowO, 'glow');
    b.cyl(0.06, 0.4, -0.65, 0.95, -0.45, C.dark, 'metal');
    b.smoke(-0.65, 1.4, -0.45, 'smoke');
    // log pile
    for (let i = 0; i < 3; i++) b.cyl(0.09, 0.8, 0.55, 0.19, -0.55 + i * 0.19, C.wood, 'paint', { axis: 'x', seg: 8 });
    for (let i = 0; i < 2; i++) b.cyl(0.09, 0.8, 0.55, 0.36, -0.45 + i * 0.19, '#7a4b29', 'paint', { axis: 'x', seg: 8 });
    // saw table
    b.box(0.8, 0.32, 0.42, 0.45, 0.1, 0.42, C.grey, 'metal');
    b.box(0.82, 0.05, 0.44, 0.45, 0.42, 0.42, C.yellow);
    b.anim({ type: 'spin', axis: 'x', speed: 14, pivot: [0.45, 0.47, 0.42] }, (m) => {
      m.cyl(0.2, 0.025, 0.45, 0.47, 0.42, C.steel, 'metal', { axis: 'x', seg: 16 });
      for (let i = 0; i < 6; i++) m.box(0.03, 0.06, 0.04, 0.45, 0.47 + Math.cos(i) * 0.19, 0.42 + Math.sin(i) * 0.19, C.dark, 'metal', { center: true, rx: i });
    });
    chute(b, s, 0.5, 0.12);
  },
  steinbruch(b) {
    const s = 2; base(b, s, 0.1, '#86817a');
    // gravel pile
    b.ico(0.38, -0.45, 0.12, -0.4, '#8c8a85', 'paint', { sy: 0.6 });
    b.ico(0.25, -0.65, 0.12, 0.1, '#77746e', 'paint', { sy: 0.55 });
    // frame and hopper
    for (const x of [-0.05, 0.75]) for (const z of [-0.5, 0.25]) b.box(0.08, 0.9, 0.08, x, 0.1, z, C.yellow);
    b.box(0.9, 0.08, 0.85, 0.35, 0.95, -0.12, C.yellow);
    b.cyl(0.42, 0.45, 0.35, 0.95, -0.12, C.grey, 'metal', { rt: 0.48, seg: 4, ry: Math.PI / 4 });
    b.box(0.7, 0.35, 0.6, 0.35, 0.45, -0.12, C.dark, 'metal');
    b.anim({ type: 'spin', axis: 'x', speed: 6, pivot: [0.35, 0.62, -0.25] }, (m) => {
      m.cyl(0.1, 0.62, 0.35, 0.62, -0.25, C.steel, 'metal', { axis: 'x', seg: 8 });
      for (let i = 0; i < 4; i++) m.box(0.6, 0.04, 0.04, 0.35, 0.62 + Math.cos(i * 1.57) * 0.1, -0.25 + Math.sin(i * 1.57) * 0.1, C.dark, 'metal', { center: true });
    });
    b.anim({ type: 'spin', axis: 'x', speed: -6, pivot: [0.35, 0.62, 0.02] }, (m) => {
      m.cyl(0.1, 0.62, 0.35, 0.62, 0.02, C.steel, 'metal', { axis: 'x', seg: 8 });
      for (let i = 0; i < 4; i++) m.box(0.6, 0.04, 0.04, 0.35, 0.62 + Math.cos(i * 1.57 + 0.6) * 0.1, 0.02 + Math.sin(i * 1.57 + 0.6) * 0.1, C.dark, 'metal', { center: true });
    });
    b.box(0.45, 0.06, 0.7, 0.5, 0.25, 0.5, C.black, 'paint', { rx: 0.35 });
    b.box(0.2, 0.25, 0.3, -0.3, 0.1, 0.6, C.orange);
    chute(b, s, 0.5, 0.12);
  },
  erzbohrer(b) {
    const s = 2; base(b, s, 0.12, '#6f6a63');
    b.box(1.5, 0.14, 1.5, 0, 0.12, -0.05, C.dark, 'metal');
    // derrick
    const H = 2.1;
    for (const [x, z] of [[-0.55, -0.6], [0.55, -0.6], [-0.55, 0.5], [0.55, 0.5]]) b.box(0.08, H, 0.08, x * 0.75, 0.26, z * 0.75 - 0.05, C.yellow, 'paint', { rz: -x * 0.12, rx: z * 0.12 });
    for (let k = 0; k < 4; k++) {
      const y = 0.55 + k * 0.45, w = 0.85 - k * 0.12;
      b.box(w, 0.05, 0.05, 0, y, -0.5 * (1 - k * 0.12) - 0.05, C.yellow);
      b.box(w, 0.05, 0.05, 0, y, 0.4 * (1 - k * 0.12) - 0.05, C.yellow);
      b.box(0.05, 0.05, w, -0.42 * (1 - k * 0.12), y, -0.05, C.yellow);
      b.box(0.05, 0.05, w, 0.42 * (1 - k * 0.12), y, -0.05, C.yellow);
    }
    b.box(0.5, 0.3, 0.5, 0, H + 0.2, -0.05, C.orange);
    b.box(0.2, 0.08, 0.2, 0, H + 0.5, -0.05, C.glowR, 'glow');
    // motor at the side
    b.box(0.45, 0.4, 0.38, -0.5, 0.26, 0.52, C.blue);
    b.cyl(0.13, 0.4, -0.5, 0.48, 0.52, C.steel, 'metal', { axis: 'x' });
    b.box(0.4, 0.35, 0.35, 0.55, 0.26, -0.6, C.rust);
    b.anim({ type: 'drill', axis: 'y', speed: 9, amp: 0.18, pivot: [0, 0, -0.05] }, (m) => {
      m.cyl(0.07, 1.7, 0, 0.3, -0.05, C.steel, 'metal', { seg: 8 });
      m.cyl(0.16, 0.25, 0, 0.25, -0.05, C.dark, 'metal', { rt: 0.05, seg: 6 });
      for (let i = 0; i < 6; i++) m.box(0.22, 0.04, 0.04, 0, 0.6 + i * 0.2, -0.05, C.dark, 'metal', { ry: i * 0.9 });
    });
    chute(b, s, 0.5, 0.26);
  },
  oelpumpe(b) {
    const s = 2; base(b, s, 0.12, '#5a5650');
    b.cyl(0.32, 0.12, 0.3, 0.12, 0.45, C.black, 'paint', { seg: 12 });
    // A-frame
    for (const x of [-0.25, 0.25]) { b.box(0.07, 1.1, 0.07, x, 0.12, -0.15, C.orange, 'paint', { rx: 0.22 }); b.box(0.07, 1.1, 0.07, x, 0.12, -0.55, C.orange, 'paint', { rx: -0.22 }); }
    b.box(0.6, 0.08, 0.1, 0, 1.15, -0.35, C.orange);
    b.box(0.5, 0.35, 0.4, 0, 0.12, -0.75, C.dark, 'metal');
    b.anim({ type: 'swing', axis: 'x', speed: 2.4, amp: 0.32, pivot: [0, 1.2, -0.35] }, (m) => {
      m.box(0.14, 0.14, 1.6, 0, 1.13, -0.3, C.dark, 'metal');
      m.box(0.2, 0.42, 0.18, 0, 0.92, 0.48, C.orange, 'paint', { rx: 0.25 });
      m.box(0.03, 0.75, 0.03, 0, 0.3, 0.55, C.steel, 'metal');
    });
    b.anim({ type: 'spin', axis: 'x', speed: 2.4, pivot: [0, 0.5, -0.75] }, (m) => {
      m.box(0.55, 0.12, 0.7, 0, 0.44, -0.75, C.grey, 'metal', { center: true, sy: 1, sz: 1 });
      m.box(0.56, 0.18, 0.22, 0, 0.5, -1.0, C.red, 'paint', { center: true });
    });
    b.box(0.28, 0.5, 0.28, -0.6, 0.12, 0.55, C.dark, 'metal');
    b.cyl(0.05, 0.5, -0.32, 0.25, 0.55, C.steel, 'metal', { axis: 'x' });
    chute(b, s, 0.5, 0.12);
  },
  schmelzofen(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, C.concrete);
    b.box(2.2, 1.2, 1.9, 0, 0.12, -0.25, C.brick);
    for (let i = 0; i < 6; i++) b.box(2.22, 0.03, 1.92, 0, 0.3 + i * 0.17, -0.25, '#83402f');
    b.box(2.3, 0.12, 2.0, 0, 1.32, -0.25, C.dark, 'metal');
    b.box(1.3, 0.25, 1.2, 0, 1.44, -0.35, C.dark, 'metal', { sx: 1 });
    // chimney
    b.cyl(0.28, 1.9, -0.65, 1.32, -0.7, '#7d3b2b', 'paint', { rt: 0.22 });
    b.cyl(0.24, 0.14, -0.65, 3.2, -0.7, C.dark, 'metal');
    b.smoke(-0.65, 3.4, -0.7, 'smoke');
    // furnace mouth
    b.box(0.9, 0.55, 0.06, 0, 0.32, 0.72, C.dark, 'metal');
    b.box(0.7, 0.4, 0.04, 0, 0.38, 0.75, C.glowO, 'glow');
    // pipes and hopper at the back
    b.cyl(0.07, 2.0, 0, 1.0, -1.3, C.steel, 'metal', { axis: 'x' });
    b.cyl(0.35, 0.5, 0.7, 1.4, -0.9, C.grey, 'metal', { rt: 0.45, seg: 4, ry: Math.PI / 4 });
    // fan
    b.box(0.5, 0.5, 0.12, 1.15, 0.5, 0.1, C.dark, 'metal', { ry: Math.PI / 2 });
    b.anim({ type: 'spin', axis: 'x', speed: 10, pivot: [1.22, 0.75, 0.1] }, (m) => {
      for (let i = 0; i < 4; i++) m.box(0.02, 0.4, 0.09, 1.22, 0.75, 0.1, C.steel, 'metal', { center: true, rx: (i * Math.PI) / 4 });
    });
    chute(b, s, 0, 0.12);
  },
  schneidemaschine(b) {
    const s = 2;
    inputs(b, s); base(b, s, 0.1, '#8d877d');
    b.box(1.5, 0.5, 1.1, 0, 0.1, -0.15, C.teal);
    b.box(1.55, 0.06, 1.15, 0, 0.6, -0.15, C.dark, 'metal');
    b.box(0.5, 0.4, 0.4, -0.5, 0.66, -0.4, C.yellow);
    b.box(0.5, 0.26, 0.04, -0.5, 0.72, -0.19, C.glowB, 'glow');
    b.box(0.08, 0.5, 0.08, 0.4, 0.66, -0.6, C.yellow);
    b.box(0.08, 0.08, 0.9, 0.4, 1.12, -0.2, C.yellow);
    b.anim({ type: 'spin', axis: 'x', speed: 18, pivot: [0.4, 0.75, -0.05] }, (m) => {
      m.cyl(0.32, 0.03, 0.4, 0.75, -0.05, C.steel, 'metal', { axis: 'x', seg: 20 });
      for (let i = 0; i < 10; i++) m.box(0.04, 0.07, 0.05, 0.4, 0.75 + Math.cos(i * 0.628) * 0.31, -0.05 + Math.sin(i * 0.628) * 0.31, C.dark, 'metal', { center: true, rx: -i * 0.628 });
    });
    b.box(0.5, 0.25, 0.3, 0.5, 0.1, 0.62, '#d9c48f', 'paint', { sy: 0.6 });
    chute(b, s, 0.5, 0.1);
  },
  metallpresse(b) {
    const s = 2;
    inputs(b, s); base(b, s, 0.12, '#7f7b75');
    b.box(1.5, 0.4, 1.2, 0, 0.12, -0.1, C.blue);
    for (const x of [-0.55, 0.55]) b.box(0.25, 1.4, 0.4, x, 0.5, -0.15, C.blue);
    b.box(1.5, 0.45, 0.6, 0, 1.85, -0.15, C.blue);
    b.box(0.9, 0.08, 0.7, 0, 0.52, -0.1, C.dark, 'metal');
    b.box(0.3, 0.1, 0.05, 0.55, 1.95, 0.16, C.glowY, 'glow');
    b.anim({ type: 'piston', axis: 'y', speed: 4.5, amp: -0.55, pivot: [0, 0, 0] }, (m) => {
      m.box(0.8, 0.35, 0.55, 0, 1.25, -0.15, C.steel, 'metal');
      m.cyl(0.12, 0.6, 0, 1.6, -0.15, C.steel, 'metal');
    });
    b.anim({ type: 'spin', axis: 'x', speed: 4.5, pivot: [-0.8, 1.6, -0.15] }, (m) => {
      m.cyl(0.38, 0.1, -0.8, 1.6, -0.15, C.dark, 'metal', { axis: 'x', seg: 16 });
      m.box(0.11, 0.08, 0.6, -0.8, 1.6, -0.15, C.red, 'paint', { center: true });
    });
    chute(b, s, 0.5, 0.12);
  },
  drahtzieher(b) {
    const s = 2;
    inputs(b, s); base(b, s, 0.1, '#857f76');
    b.box(1.6, 0.35, 0.9, 0, 0.1, -0.2, C.orange);
    b.box(0.35, 0.5, 0.35, -0.6, 0.45, -0.2, C.dark, 'metal');
    for (let i = 0; i < 3; i++) {
      const x = -0.15 + i * 0.4;
      b.box(0.06, 0.45, 0.06, x, 0.45, -0.45, C.grey, 'metal');
      b.anim({ type: 'spin', axis: 'z', speed: 8 - i * 1.5, pivot: [x, 0.75, -0.25] }, (m) => {
        m.cyl(0.2, 0.3, x, 0.75, -0.25, C.dark, 'metal', { axis: 'z', seg: 14 });
        m.cyl(0.15, 0.24, x, 0.75, -0.25, C.copper, 'metal', { axis: 'z', seg: 14 });
      });
    }
    b.cyl(0.015, 1.3, 0.2, 0.77, -0.05, C.copper, 'metal', { axis: 'x' });
    b.box(0.3, 0.2, 0.2, 0.6, 0.45, 0.35, C.dark, 'metal');
    b.box(0.2, 0.08, 0.02, 0.6, 0.55, 0.46, C.glowG, 'glow');
    chute(b, s, 0.5, 0.1);
  },
  montageanlage(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, C.concrete);
    b.box(2.5, 0.25, 2.3, 0, 0.12, -0.15, C.dark, 'metal');
    // walls and roof (open front)
    b.box(0.12, 1.5, 2.3, -1.2, 0.37, -0.15, C.white);
    b.box(0.12, 1.5, 2.3, 1.2, 0.37, -0.15, C.white);
    b.box(2.5, 1.5, 0.12, 0, 0.37, -1.25, C.white);
    b.box(2.6, 0.14, 2.4, 0, 1.87, -0.15, C.grey, 'metal');
    b.box(2.52, 0.12, 0.05, 0, 1.6, -1.31, C.yellow);
    b.box(0.13, 0.12, 2.32, -1.27, 1.6, -0.15, C.yellow);
    b.box(0.13, 0.12, 2.32, 1.27, 1.6, -0.15, C.yellow);
    b.box(0.7, 0.35, 0.7, 0.6, 2.0, -0.6, C.grey, 'metal');
    b.anim({ type: 'spin', axis: 'y', speed: 9, pivot: [0.6, 0, -0.6] }, (m) => {
      for (let i = 0; i < 4; i++) m.box(0.55, 0.02, 0.1, 0.6, 2.36, -0.6, C.dark, 'metal', { ry: (i * Math.PI) / 4 });
    });
    // work table and robot
    b.box(1.2, 0.4, 0.7, 0, 0.37, 0.2, C.steel, 'metal');
    b.box(0.5, 0.15, 0.4, 0.2, 0.77, 0.2, C.orange);
    b.cyl(0.18, 0.2, -0.55, 0.37, -0.55, C.dark, 'metal');
    b.anim({ type: 'swing', axis: 'y', speed: 2.2, amp: 1.1, pivot: [-0.55, 0, -0.55] }, (m) => {
      m.cyl(0.12, 0.5, -0.55, 0.57, -0.55, C.orange);
      m.box(0.13, 0.13, 0.95, -0.55, 1.0, -0.15, C.orange, 'paint', { rx: 0.5 });
      m.box(0.1, 0.1, 0.6, -0.55, 0.92, 0.35, C.orange, 'paint', { rx: -0.6 });
      m.box(0.16, 0.12, 0.08, -0.55, 0.68, 0.6, C.dark, 'metal');
    });
    b.box(0.25, 0.25, 0.05, 1.0, 1.1, 1.0, C.glowG, 'glow');
    b.box(0.3, 1.0, 0.25, 1.0, 0.12, 1.0, C.dark, 'metal');
    chute(b, s, 0, 0.12);
  },
  stahlwerk(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, '#77736c');
    b.box(2.6, 1.6, 1.6, 0, 0.12, -0.55, '#4f565e', 'metal');
    b.box(2.7, 0.25, 1.7, 0, 1.72, -0.55, C.orange);
    b.box(2.0, 0.9, 1.2, 0.2, 1.97, -0.65, '#5d646d', 'metal');
    for (const x of [-0.8, 0.95]) { b.cyl(0.26, 2.6, x, 1.72, -1.0, C.dark, 'metal', { rt: 0.2 }); b.box(0.5, 0.12, 0.5, x, 3.6, -1.0, C.red, 'paint', { sx: 1 }); b.smoke(x, 4.4, -1.0, 'smoke'); }
    // ladle with glow
    b.cyl(0.42, 0.5, -0.4, 0.12, 0.65, C.dark, 'metal', { rt: 0.5 });
    b.cyl(0.38, 0.03, -0.4, 0.6, 0.65, C.glowR, 'glow');
    b.box(1.1, 0.7, 0.06, 0.55, 0.3, 0.27, C.dark, 'metal');
    b.box(0.9, 0.5, 0.04, 0.55, 0.4, 0.3, C.glowO, 'glow');
    b.box(0.08, 1.9, 0.08, -1.2, 0.12, 0.9, C.yellow);
    b.box(0.08, 1.9, 0.08, 1.2, 0.12, 0.9, C.yellow);
    b.box(2.5, 0.12, 0.12, 0, 1.95, 0.9, C.yellow);
    b.anim({ type: 'slide', axis: 'x', speed: 0.9, amp: 0.9, pivot: [0, 0, 0] }, (m) => {
      m.box(0.35, 0.18, 0.3, 0, 1.78, 0.9, C.orange);
      m.cyl(0.015, 0.8, 0, 1.0, 0.9, C.steel, 'metal', { seg: 4 });
      m.box(0.22, 0.12, 0.22, 0, 0.88, 0.9, C.dark, 'metal');
    });
    chute(b, s, 0, 0.12);
  },
  chemieanlage(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, C.concrete);
    b.cyl(0.55, 1.8, -0.6, 0.12, -0.5, C.white, 'gloss');
    b.sphere(0.55, -0.6, 1.92, -0.5, C.white, 'gloss', { seg2: 6, sy: 0.4 });
    b.cyl(0.4, 1.3, 0.55, 0.12, -0.6, '#9fc8b0', 'gloss');
    b.cyl(0.18, 2.8, 0.8, 0.12, 0.45, C.grey, 'metal', { seg: 10 });
    for (let i = 0; i < 5; i++) b.cyl(0.24, 0.05, 0.8, 0.5 + i * 0.5, 0.45, C.dark, 'metal', { seg: 10 });
    b.smoke(0.8, 3.1, 0.45, 'steam');
    for (const [x, z, len, ax] of [[0, -0.5, 1.2, 'x'], [-0.6, 0.3, 1.0, 'z'], [0.2, 0.45, 1.0, 'x']]) b.cyl(0.07, len, x, 1.0, z, C.steel, 'metal', { axis: ax });
    b.box(0.12, 0.12, 0.12, -0.05, 0.94, -0.5, C.red);
    b.box(0.12, 0.12, 0.12, -0.6, 0.94, 0.3, C.red);
    b.box(0.6, 0.6, 0.45, -0.6, 0.12, 0.7, C.green);
    b.box(0.3, 0.12, 0.02, -0.6, 0.5, 0.93, C.glowG, 'glow');
    b.anim({ type: 'spin', axis: 'y', speed: 3, pivot: [-0.6, 0, -0.5] }, (m) => {
      m.cyl(0.05, 0.4, -0.6, 2.05, -0.5, C.steel, 'metal');
      m.box(0.5, 0.06, 0.08, -0.6, 2.4, -0.5, C.yellow);
    });
    chute(b, s, 0, 0.12);
  },
  kunststoffwerk(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, C.concrete);
    b.box(2.4, 0.4, 0.8, 0, 0.12, -0.2, C.dark, 'metal');
    b.cyl(0.25, 2.0, -0.1, 0.8, -0.2, C.steel, 'metal', { axis: 'x' });
    for (let i = 0; i < 5; i++) b.cyl(0.28, 0.1, -0.85 + i * 0.32, 0.8, -0.2, C.glowO, 'glow', { axis: 'x' });
    b.cyl(0.35, 0.5, -0.8, 1.02, -0.2, C.teal, 'paint', { rt: 0.45, seg: 4, ry: Math.PI / 4 });
    b.box(0.6, 1.2, 0.6, 0.9, 0.12, -0.95, '#d6dbe1');
    b.box(0.4, 0.3, 0.03, 0.9, 0.8, -0.64, C.glowB, 'glow');
    b.box(0.8, 0.9, 0.6, -0.8, 0.12, -1.0, C.teal);
    for (let i = 0; i < 3; i++) {
      const z = 0.3 + i * 0.25;
      b.anim({ type: 'spin', axis: 'x', speed: 6, pivot: [0.6, 0.6, z] }, (m) => m.cyl(0.1, 0.9, 0.6, 0.6, z, C.steel, 'metal', { axis: 'x', seg: 10 }));
    }
    b.box(1.0, 0.5, 0.9, 0.6, 0.12, 0.55, C.dark, 'metal');
    b.box(0.9, 0.03, 0.8, 0.6, 0.72, 0.55, C.white);
    chute(b, s, 0, 0.12);
  },
  elektronik(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, '#b9b6ae');
    b.box(2.6, 1.4, 2.2, 0, 0.12, -0.2, C.white);
    b.box(2.62, 0.18, 2.22, 0, 0.9, -0.2, C.blue);
    b.box(1.8, 0.7, 0.04, 0, 0.3, 0.92, C.glass, 'gloss');
    for (let i = 0; i < 6; i++) b.box(0.12, 0.05, 0.02, -0.75 + i * 0.3, 0.5, 0.95, i % 2 ? C.glowG : C.glowB, 'glow');
    b.box(2.7, 0.1, 2.3, 0, 1.52, -0.2, C.grey, 'metal');
    for (const x of [-0.6, 0.6]) {
      b.cyl(0.35, 0.25, x, 1.62, -0.4, C.grey, 'metal');
      b.anim({ type: 'spin', axis: 'y', speed: 12, pivot: [x, 0, -0.4] }, (m) => { for (let i = 0; i < 3; i++) m.box(0.6, 0.02, 0.12, x, 1.88, -0.4, C.dark, 'metal', { ry: (i * Math.PI) / 3 }); });
    }
    b.box(0.5, 0.5, 0.5, 1.0, 1.62, -1.0, C.grey, 'metal');
    b.box(0.08, 0.08, 0.08, 1.2, 1.4, 0.92, C.glowR, 'glow');
    chute(b, s, 0, 0.12);
  },
  verpackung(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, C.concrete);
    b.box(2.4, 0.45, 0.8, 0, 0.12, 0.25, C.dark, 'metal');
    for (let i = 0; i < 7; i++) {
      const x = -1.05 + i * 0.35;
      b.anim({ type: 'spin', axis: 'z', speed: 7, pivot: [x, 0.6, 0.25] }, (m) => m.cyl(0.06, 0.7, x, 0.6, 0.25, C.steel, 'metal', { axis: 'z', seg: 8 }));
    }
    b.box(0.08, 1.4, 0.08, -0.2, 0.12, -0.25, C.yellow);
    b.box(0.08, 1.4, 0.08, 0.6, 0.12, -0.25, C.yellow);
    b.box(0.9, 0.12, 0.12, 0.2, 1.5, -0.25, C.yellow);
    b.anim({ type: 'spin', axis: 'y', speed: 3, pivot: [0.2, 0, 0.25] }, (m) => {
      m.cyl(0.04, 0.5, 0.2, 1.0, 0.25, C.steel, 'metal');
      m.box(0.7, 0.06, 0.06, 0.2, 1.0, 0.25, C.orange);
      m.cyl(0.08, 0.3, 0.55, 0.7, 0.25, '#e6e6e6', 'paint');
    });
    for (const [x, z, h] of [[-0.8, -0.8, 0.5], [-0.35, -0.85, 0.35], [-0.6, -0.45, 0.3], [0.9, -0.8, 0.45]]) b.box(0.38, h, 0.38, x, 0.12, z, C.plank);
    b.box(0.38, 0.05, 0.38, -0.8, 0.62, -0.8, '#9c7442');
    chute(b, s, 0, 0.12);
  },
  recycling(b) {
    const s = 3;
    inputs(b, s); base(b, s, 0.12, C.concrete);
    b.box(0.25, 0.9, 1.6, -1.0, 0.12, -0.2, C.green);
    b.box(0.25, 0.9, 1.6, 1.0, 0.12, -0.2, C.green);
    b.anim({ type: 'spin', axis: 'x', speed: 2.2, pivot: [0, 0.95, -0.2] }, (m) => {
      m.cyl(0.6, 1.7, 0, 0.95, -0.2, '#3d7a45', 'paint', { axis: 'x', seg: 12 });
      for (let i = 0; i < 6; i++) m.box(1.72, 0.06, 0.08, 0, 0.95 + Math.cos(i) * 0.6, -0.2 + Math.sin(i) * 0.6, C.dark, 'metal', { center: true });
    });
    b.cyl(0.35, 0.6, 0, 1.4, -1.0, C.grey, 'metal', { rt: 0.5, seg: 4, ry: Math.PI / 4 });
    b.box(0.6, 0.6, 0.06, 0, 0.5, 1.1, C.dark, 'metal');
    b.torus(0.18, 0.04, 0, 0.82, 1.14, C.glowG, 'glow', { seg: 3, seg2: 4 });
    b.box(0.5, 0.35, 0.4, 0.95, 0.12, 0.8, '#6d6a64', 'paint', { sy: 0.6 });
    chute(b, s, 0, 0.12);
  },
  windrad(b) {
    const s = 2; base(b, s, 0.1, '#87837b');
    b.cyl(0.28, 0.3, 0, 0.1, 0, C.concrete);
    b.cyl(0.18, 4.6, 0, 0.4, 0, C.white, 'paint', { rt: 0.09, seg: 12 });
    b.box(0.32, 0.32, 0.75, 0, 4.85, -0.05, C.white);
    b.box(0.05, 0.05, 0.05, 0, 5.2, -0.3, C.glowR, 'glow');
    b.anim({ type: 'rotor', axis: 'z', speed: 1.6, pivot: [0, 5.0, 0.36] }, (m) => {
      m.sphere(0.14, 0, 5.0, 0.38, C.white, 'paint', { sz: 1.4 });
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        m.box(0.14, 2.0, 0.04, Math.sin(a) * 1.0, 5.0 - 0 + Math.cos(a) * 1.0 - 1.0 + 1.0, 0.38, C.white, 'paint', { center: true, rz: -a });
      }
    });
  },
  generator(b) {
    const s = 2;
    inputs(b, s, true); base(b, s, 0.12, '#7c776f');
    b.box(1.2, 0.65, 0.8, -0.1, 0.12, -0.35, C.red);
    b.box(1.25, 0.06, 0.85, -0.1, 0.77, -0.35, C.dark, 'metal');
    for (let i = 0; i < 4; i++) b.cyl(0.08, 0.2, -0.5 + i * 0.27, 0.83, -0.35, C.steel, 'metal');
    b.box(0.3, 0.6, 0.85, 0.7, 0.12, -0.35, C.dark, 'metal');
    for (let i = 0; i < 6; i++) b.box(0.32, 0.03, 0.87, 0.7, 0.2 + i * 0.08, -0.35, C.grey, 'metal');
    b.cyl(0.08, 1.2, -0.6, 0.77, -0.65, C.dark, 'metal');
    b.smoke(-0.6, 2.0, -0.65, 'smoke');
    b.anim({ type: 'spin', axis: 'x', speed: 12, pivot: [-0.78, 0.45, 0.2] }, (m) => {
      m.cyl(0.3, 0.1, -0.78, 0.45, 0.2, C.dark, 'metal', { axis: 'x', seg: 16 });
      m.box(0.11, 0.5, 0.08, -0.78, 0.45, 0.2, C.yellow, 'paint', { center: true });
    });
    b.box(0.5, 0.45, 0.45, 0.35, 0.12, 0.42, C.rust);
    b.box(0.3, 0.12, 0.02, -0.1, 0.5, 0.06, C.glowY, 'glow');
  },
  solar(b) {
    const s = 2; base(b, s, 0.08, '#8d8a83');
    for (const x of [-0.5, 0.5]) b.box(0.08, 0.55, 0.08, x, 0.08, 0.1, C.grey, 'metal');
    b.cyl(0.04, 1.2, 0, 0.62, 0.1, C.grey, 'metal', { axis: 'x' });
    b.anim({ type: 'solar', axis: 'x', speed: 0, pivot: [0, 0.62, 0.1] }, (m) => {
      m.box(1.8, 0.05, 1.5, 0, 0.62, 0.1, C.grey, 'metal', { center: true });
      m.box(1.74, 0.02, 1.44, 0, 0.655, 0.1, '#1c3156', 'gloss', { center: true });
      for (let i = 1; i < 4; i++) m.box(0.015, 0.025, 1.44, -0.87 + i * 0.435, 0.66, 0.1, '#5d7bad', 'metal', { center: true });
      for (let i = 1; i < 3; i++) m.box(1.74, 0.025, 0.015, 0, 0.66, 0.1 - 0.72 + i * 0.48, '#5d7bad', 'metal', { center: true });
    });
  },
  kraftwerk(b) {
    const s = 3;
    inputs(b, s, true); base(b, s, 0.12, '#7c776f');
    b.lathe([[0.95, 0], [0.78, 0.8], [0.62, 1.6], [0.66, 2.2], [0.74, 2.6], [0.7, 2.6]], -0.45, 0.12, -0.4, '#c9c6bf', 'paint', { seg: 20 });
    b.smoke(-0.45, 2.9, -0.4, 'steam');
    b.box(1.0, 1.0, 1.4, 0.85, 0.12, 0.1, '#5b6470', 'metal');
    b.box(1.05, 0.08, 1.45, 0.85, 1.12, 0.1, C.yellow);
    b.cyl(0.14, 2.2, 1.0, 1.12, -0.85, C.dark, 'metal', { rt: 0.11 });
    b.smoke(1.0, 3.5, -0.85, 'smoke');
    b.cyl(0.25, 1.0, 0.0, 0.5, 0.9, C.steel, 'metal', { axis: 'x' });
    b.box(0.6, 0.35, 0.04, 0.85, 0.5, 0.82, C.glowO, 'glow');
    b.anim({ type: 'spin', axis: 'x', speed: 10, pivot: [-0.55, 0.5, 0.9] }, (m) => {
      m.cyl(0.3, 0.08, -0.55, 0.5, 0.9, C.dark, 'metal', { axis: 'x', seg: 14 });
      m.box(0.09, 0.5, 0.06, -0.55, 0.5, 0.9, C.yellow, 'paint', { center: true });
    });
  },
  akkuspeicher(b) {
    const s = 2; base(b, s, 0.1, '#8b8880');
    for (const x of [-0.42, 0.42]) {
      b.box(0.72, 0.8, 1.5, x, 0.1, -0.05, C.white);
      b.box(0.74, 0.08, 1.52, x, 0.9, -0.05, C.teal);
      for (let i = 0; i < 4; i++) b.box(0.03, 0.6, 0.03, x - 0.36 + 0.18 * (i + 0.5) * 0.98, 0.2, 0.71, C.grey, 'metal');
      b.box(0.5, 0.08, 0.02, x, 0.55, 0.72, C.glowG, 'glow');
    }
    b.box(0.15, 0.4, 0.15, 0, 0.9, -0.6, C.dark, 'metal');
  },
  strommast(b) {
    b.box(0.5, 0.06, 0.5, 0, 0, 0, C.slab);
    b.cyl(0.07, 3.0, 0, 0.06, 0, C.wood, 'paint', { rt: 0.05, seg: 8 });
    b.box(0.9, 0.08, 0.1, 0, 2.8, 0, C.wood);
    for (const x of [-0.38, 0, 0.38]) b.cyl(0.035, 0.12, x, 2.88, 0, '#6aa7c9', 'gloss', { seg: 6 });
    b.box(0.08, 0.08, 0.08, 0, 3.05, 0, C.glowY, 'glow');
  },
  lagerhaus(b) {
    const s = 2;
    inputs(b, s); base(b, s, 0.1, C.concrete);
    b.box(1.6, 0.8, 1.6, 0, 0.1, -0.05, '#9aa4ae', 'metal');
    b.cyl(0.8, 1.6, 0, 0.9, -0.05, '#7f8a95', 'metal', { axis: 'z', seg: 12 });
    b.box(1.61, 0.05, 1.61, 0, 0.88, -0.05, C.orange);
    b.box(0.7, 0.65, 0.04, 0.4, 0.1, 0.76, '#5b6570', 'metal');
    for (let i = 0; i < 6; i++) b.box(0.7, 0.02, 0.05, 0.4, 0.15 + i * 0.1, 0.77, '#46505a', 'metal');
    b.box(0.3, 0.3, 0.3, -0.5, 0.1, 0.7, C.plank);
    b.box(0.25, 0.25, 0.25, -0.5, 0.4, 0.7, '#a77a45');
    b.box(0.1, 0.06, 0.02, -0.15, 0.6, 0.77, C.glowY, 'glow');
    chute(b, s, 0.5, 0.1);
  },
  verkauf(b) {
    const s = 2;
    inputs(b, s, true); base(b, s, 0.1, '#77736c');
    b.box(1.8, 0.45, 1.0, 0, 0.1, -0.35, '#8a8f96', 'metal');
    b.box(1.82, 0.05, 1.02, 0, 0.55, -0.35, C.yellow);
    // truck
    b.box(0.5, 0.45, 0.5, -0.55, 0.6, -0.4, C.red);
    b.box(0.46, 0.2, 0.03, -0.55, 0.78, -0.14, C.glass, 'gloss');
    b.box(1.05, 0.6, 0.55, 0.3, 0.6, -0.4, C.white);
    b.box(1.07, 0.1, 0.57, 0.3, 0.75, -0.4, C.blue);
    for (const x of [-0.55, 0.05, 0.55]) for (const z of [-0.68, -0.12]) b.cyl(0.12, 0.08, x, 0.6, z, C.black, 'paint', { axis: 'z', seg: 10 });
    // sign with a coin
    b.box(0.06, 1.1, 0.06, -0.75, 0.1, 0.55, C.grey, 'metal');
    b.cyl(0.28, 0.06, -0.75, 1.35, 0.55, C.yellow, 'paint', { axis: 'z', seg: 18 });
    b.cyl(0.18, 0.07, -0.75, 1.35, 0.55, C.glowY, 'glow', { axis: 'z', seg: 18 });
    b.box(0.9, 0.2, 0.5, 0.35, 0.1, 0.55, C.dark, 'metal');
  },
  zentrale(b) {
    const s = 4;
    inputs(b, s, true); base(b, s, 0.12, '#b3aea5');
    b.box(3.0, 2.4, 2.4, -0.2, 0.12, -0.5, '#dfe3e8');
    for (let f = 0; f < 3; f++) {
      b.box(3.02, 0.08, 2.42, -0.2, 0.85 + f * 0.75, -0.5, '#9aa3ad', 'metal');
      for (let i = 0; i < 6; i++) b.box(0.36, 0.42, 0.03, -1.45 + i * 0.5, 0.3 + f * 0.75, 0.71, C.glass, 'gloss');
    }
    b.box(2.6, 0.12, 0.03, -0.2, 1.35, 0.73, C.glowB, 'glow');
    b.box(3.1, 0.18, 2.5, -0.2, 2.52, -0.5, C.dark, 'metal');
    b.box(1.6, 0.5, 0.12, -0.2, 2.7, 0.62, C.yellow);
    b.box(1.4, 0.3, 0.02, -0.2, 2.8, 0.69, '#2a2210');
    // entrance
    b.box(0.9, 0.06, 0.8, 0.2, 0.12, 1.1, '#8d8880');
    b.box(1.0, 0.08, 0.9, 0.2, 0.95, 1.05, C.dark, 'metal');
    b.box(0.6, 0.8, 0.04, 0.2, 0.12, 0.72, C.glowY, 'glow');
    // flag and dish
    b.cyl(0.03, 2.4, 1.6, 0.12, 1.4, C.steel, 'metal', { seg: 6 });
    b.anim({ type: 'flag', axis: 'y', speed: 2, amp: 0.25, pivot: [1.6, 0, 1.4] }, (m) => {
      m.box(0.6, 0.38, 0.02, 1.9, 2.1, 1.4, C.red);
      m.box(0.1, 0.26, 0.025, 1.9, 2.16, 1.4, C.white);
      m.box(0.26, 0.1, 0.025, 1.9, 2.24, 1.4, C.white);
    });
    b.cyl(0.05, 0.4, 0.8, 2.7, -1.2, C.grey, 'metal');
    b.anim({ type: 'spin', axis: 'y', speed: 0.4, pivot: [0.8, 0, -1.2] }, (m) => {
      m.sphere(0.35, 0.8, 3.2, -1.2, C.white, 'paint', { sy: 0.35, rx: 0.9, seg: 12, seg2: 6 });
      m.cyl(0.02, 0.35, 0.8, 3.2, -1.0, C.dark, 'metal', { rx: 0.9 });
    });
    // parking and planters
    for (let i = 0; i < 3; i++) b.box(0.04, 0.01, 0.6, -1.6 + i * 0.5, 0.12, 1.4, C.white);
    b.box(0.45, 0.25, 0.25, -1.4, 0.12, 1.35, C.blue);
    b.box(0.3, 0.15, 0.24, -1.45, 0.37, 1.35, '#2b4a7a');
    b.box(0.4, 0.2, 0.4, 1.6, 0.12, 0.3, '#6b5a45');
    b.ico(0.3, 1.6, 0.6, 0.3, '#3f8a46');
  },
  splitter(b) {
    b.box(0.9, 0.3, 0.9, 0, 0, 0, C.dark, 'metal');
    b.box(0.92, 0.08, 0.92, 0, 0.3, 0, C.orange);
    for (const [a, x, z] of [[0, 0, -0.3], [-Math.PI / 2, -0.3, 0], [Math.PI / 2, 0.3, 0]]) b.cone(0.09, 0.2, x, 0.39, z, C.glowY, 'glow', { seg: 3, rx: -Math.PI / 2, ry: a, sy: 1 });
    b.box(0.2, 0.06, 0.2, 0, 0.38, 0.2, C.white);
    b.box(0.7, 0.12, 0.06, 0, 0.26, 0.46, '#3fd18b');
    for (const [x, z, w, d] of [[0, -0.46, 0.5, 0.06], [-0.46, 0, 0.06, 0.5], [0.46, 0, 0.06, 0.5]]) b.box(w, 0.12, d, x, 0.26, z, '#ffd23a');
  },
  merger(b) {
    b.box(0.9, 0.3, 0.9, 0, 0, 0, C.dark, 'metal');
    b.box(0.92, 0.08, 0.92, 0, 0.3, 0, C.teal);
    b.cone(0.12, 0.26, 0, 0.39, -0.25, C.glowB, 'glow', { seg: 3, rx: -Math.PI / 2 });
    b.box(0.6, 0.05, 0.12, 0, 0.38, 0.15, C.white);
    for (const [x, z, w, d] of [[0, 0.46, 0.6, 0.06], [-0.46, 0, 0.06, 0.6], [0.46, 0, 0.06, 0.6]]) b.box(w, 0.12, d, x, 0.26, z, '#3fd18b');
    b.box(0.5, 0.12, 0.06, 0, 0.26, -0.46, '#ffd23a');
  },
  sortierer(b) {
    b.box(0.9, 0.32, 0.9, 0, 0, 0, C.dark, 'metal');
    b.box(0.92, 0.08, 0.92, 0, 0.32, 0, C.purple);
    b.box(0.5, 0.35, 0.12, 0, 0.4, 0.3, '#2a2d33', 'metal');
    b.box(0.36, 0.18, 0.02, 0, 0.5, 0.37, C.glowB, 'glow');
    b.cone(0.1, 0.22, 0, 0.41, -0.28, C.glowG, 'glow', { seg: 3, rx: -Math.PI / 2 });
    b.box(0.6, 0.12, 0.06, 0, 0.28, 0.46, '#3fd18b');
    for (const [x, z, w, d] of [[0, -0.46, 0.5, 0.06], [-0.46, 0, 0.06, 0.5], [0.46, 0, 0.06, 0.5]]) b.box(w, 0.12, d, x, 0.28, z, '#ffd23a');
  },
  roboterarm(b) {
    b.box(0.6, 0.12, 0.6, 0, 0, 0, C.dark, 'metal');
    b.cyl(0.2, 0.18, 0, 0.12, 0, C.yellow);
    b.anim({ type: 'arm', axis: 'y', speed: 0, pivot: [0, 0, 0] }, (m) => {
      m.cyl(0.13, 0.25, 0, 0.3, 0, C.orange);
      m.box(0.12, 0.12, 0.55, 0, 0.62, 0.12, C.orange, 'paint', { rx: -0.9 });
      m.box(0.1, 0.1, 0.5, 0, 0.72, 0.42, C.orange, 'paint', { rx: 0.7 });
      m.box(0.16, 0.08, 0.1, 0, 0.42, 0.5, C.dark, 'metal');
    });
    b.box(0.06, 0.06, 0.06, 0.2, 0.12, -0.25, C.glowG, 'glow');
    b.box(0.5, 0.05, 0.12, 0, 0.0, 0.4, '#3fd18b');
    b.box(0.5, 0.05, 0.12, 0, 0.0, -0.4, '#ffd23a');
  },
};

const cache = new Map();
export function buildingModel(type) {
  if (cache.has(type)) return cache.get(type);
  const b = new MB();
  (BUILDERS[type] || ((x) => x.box(0.8, 0.8, 0.8, 0, 0, 0, '#f0f')))(b);
  const m = b.build();
  cache.set(type, m);
  return m;
}
export function disposeModels() {
  for (const m of cache.values()) for (const p of m.parts) for (const g of Object.values(p.geos)) g.dispose();
  cache.clear();
  for (const g of itemGeoCache.values()) g.dispose();
  itemGeoCache.clear();
}

// animation transform of a moving part. t: animation clock of the building
const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _v = new THREE.Vector3();
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
export function animMatrix(spec, t, out, extra = 0) {
  const [px, py, pz] = spec.pivot;
  const ax = AX[spec.axis || 'y'];
  switch (spec.type) {
    case 'spin': case 'rotor': out.makeRotationAxis(ax, t * spec.speed); break;
    case 'swing': case 'flag': out.makeRotationAxis(ax, Math.sin(t * spec.speed) * spec.amp); break;
    case 'arm': out.makeRotationAxis(ax, extra); break;
    case 'solar': out.makeRotationAxis(ax, extra); break;
    case 'piston': {
      const k = 0.5 - 0.5 * Math.cos(t * spec.speed);
      out.makeTranslation(ax.x * spec.amp * k, ax.y * spec.amp * k, ax.z * spec.amp * k);
      return out;
    }
    case 'slide': {
      const k = Math.sin(t * spec.speed) * spec.amp;
      out.makeTranslation(ax.x * k, ax.y * k, ax.z * k);
      return out;
    }
    case 'drill': {
      out.makeRotationAxis(ax, t * spec.speed);
      const k = (0.5 - 0.5 * Math.cos(t * 1.3)) * spec.amp;
      _b.makeTranslation(0, -k, 0);
      out.premultiply(_b);
      break;
    }
    default: out.identity(); return out;
  }
  _a.makeTranslation(px, py, pz);
  _b.makeTranslation(-px, -py, -pz);
  out.premultiply(_a).multiply(_b);
  return out;
}

// ---------- belts ----------
// Local frame: travel along -z, belt surface at y 0.2. Curves: from the left (west) or the
// right (east) side to the front.
export const BELT_Y = 0.2;
export function beltGeometries() {
  const frame = (pieces) => {
    const b = new MB();
    pieces(b);
    return b.build().parts[0].geos;
  };
  const leg = (b, x, z) => b.box(0.06, 0.16, 0.06, x, 0, z, '#4a5058', 'metal');
  const straightFrame = frame((b) => {
    b.box(0.07, 0.1, 1.0, -0.44, 0.13, 0, '#c9ced4', 'metal');
    b.box(0.07, 0.1, 1.0, 0.44, 0.13, 0, '#c9ced4', 'metal');
    b.box(0.8, 0.06, 0.98, 0, 0.1, 0, '#30353b', 'metal');
    leg(b, -0.44, 0); leg(b, 0.44, 0);
  });
  const curveFrame = (side) => frame((b) => {
    const cx = side * -0.5, cz = -0.5;
    const seg = 7;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * (Math.PI / 2), a1 = ((i + 1) / seg) * (Math.PI / 2), am = (a0 + a1) / 2;
      for (const [r, w] of [[0.06, 0.07], [0.94, 0.07]]) {
        const len = r * (a1 - a0) + 0.02;
        const x = cx + side * Math.sin(am) * r, z = cz + Math.cos(am) * r;
        b.box(w, 0.1, len, x, 0.13, z, '#c9ced4', 'metal', { ry: side * (Math.PI / 2 - am) });
      }
      const x = cx + side * Math.sin(am) * 0.5, z = cz + Math.cos(am) * 0.5;
      b.box(0.8, 0.06, 0.5 * (a1 - a0) + 0.04, x, 0.1, z, '#30353b', 'metal', { ry: side * (Math.PI / 2 - am) });
    }
    leg(b, cx + side * 0.94 * Math.sin(Math.PI / 4), cz + 0.94 * Math.cos(Math.PI / 4));
  });
  // moving surface with v along the path (0 at the entry, 1 at the exit)
  const straightSurf = new THREE.PlaneGeometry(0.8, 1, 1, 1);
  straightSurf.rotateX(-Math.PI / 2);
  straightSurf.translate(0, BELT_Y - 0.035, 0);
  {
    const uv = straightSurf.attributes.uv, p = straightSurf.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.8 + 0.5, 0.5 - p.getZ(i));
  }
  const curveSurf = (side) => {
    const seg = 10, pos = [], uvs = [], idx = [];
    const cx = side * -0.5, cz = -0.5;
    for (let i = 0; i <= seg; i++) {
      const f = i / seg, a = (Math.PI / 2) * (1 - f); // a: angle from the entry side
      for (const [r, u] of [[0.1, side > 0 ? 0 : 1], [0.9, side > 0 ? 1 : 0]]) {
        // entry at the side edge (p = 0), exit at the front edge (p = 1)
        const x = cx + side * Math.cos(a) * r * 1, z = cz + Math.sin(a) * r;
        pos.push(x, BELT_Y - 0.035, z);
        uvs.push(u, f);
      }
    }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // keep the normals pointing up whichever way the triangles wind
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    return g;
  };
  return {
    frame: [straightFrame, curveFrame(1), curveFrame(-1)],
    surf: [straightSurf, curveSurf(1), curveSurf(-1)],
  };
}

// position along a belt in its local frame: curve 0 straight, 1 from the left, 2 from the right
export function beltLocal(curve, p, out) {
  if (curve === 0 || p > 1) {
    out.x = 0; out.z = 0.5 - p; out.a = 0;
    return out;
  }
  const side = curve === 1 ? 1 : -1;
  const a = (Math.PI / 2) * (1 - p);
  out.x = side * -0.5 + side * Math.cos(a) * 0.5;
  out.z = -0.5 + Math.sin(a) * 0.5;
  out.a = -side * (Math.PI / 2) * (1 - p); // heading relative to straight travel
  return out;
}

// belt surface texture: dark rubber with lighter ridges
export function beltTexture(color) {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#25282d'; g.fillRect(0, 0, 32, 64);
  g.fillStyle = color;
  for (let i = 0; i < 2; i++) {
    const y = i * 32 + 6;
    g.beginPath(); g.moveTo(3, y + 12); g.lineTo(16, y); g.lineTo(29, y + 12); g.lineTo(29, y + 18); g.lineTo(16, y + 6); g.lineTo(3, y + 18); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, 2, 64); g.fillRect(30, 0, 2, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- items ----------
const itemGeoCache = new Map();
export function itemGeometry(shape) {
  if (itemGeoCache.has(shape)) return itemGeoCache.get(shape);
  const b = new MB();
  const W = '#ffffff', D = '#7b7f86';
  switch (shape) {
    case 'chunk': b.ico(0.11, 0, 0.09, 0, W, 'paint', { sy: 0.8 }); b.ico(0.06, 0.07, 0.07, 0.04, W, 'paint'); break;
    case 'pile': b.ico(0.12, 0, 0.03, 0, W, 'paint', { sy: 0.45, detail: 1 }); break;
    case 'log': b.cyl(0.07, 0.32, 0, 0.07, 0, W, 'paint', { axis: 'x', seg: 8 }); b.cyl(0.055, 0.33, 0, 0.07, 0, '#e8c99a', 'paint', { axis: 'x', seg: 8 }); break;
    case 'ingot': b.cyl(0.13, 0.08, 0, 0, 0, W, 'metal', { rt: 0.1, seg: 4, ry: Math.PI / 4, sz: 0.55 }); break;
    case 'plank': b.box(0.3, 0.035, 0.11, 0, 0, 0, W); b.box(0.3, 0.035, 0.11, 0, 0.04, 0.02, W, 'paint', { ry: 0.15 }); break;
    case 'block': b.box(0.17, 0.15, 0.17, 0, 0, 0, W); break;
    case 'plate': b.box(0.24, 0.03, 0.24, 0, 0, 0, W, 'metal'); b.box(0.24, 0.03, 0.24, 0, 0.035, 0, W, 'metal', { ry: 0.2 }); break;
    case 'gear': b.cyl(0.1, 0.05, 0, 0, 0, W, 'metal', { seg: 12 }); for (let i = 0; i < 8; i++) b.box(0.05, 0.05, 0.05, Math.cos(i * 0.785) * 0.115, 0, Math.sin(i * 0.785) * 0.115, W, 'metal', { ry: -i * 0.785 }); b.cyl(0.03, 0.052, 0, 0, 0, D, 'metal'); break;
    case 'sheet': b.box(0.25, 0.025, 0.2, 0, 0, 0, W, 'gloss'); b.box(0.25, 0.025, 0.2, 0, 0.028, 0, W, 'gloss'); break;
    case 'coil': b.torus(0.075, 0.035, 0, 0.04, 0, W, 'metal', { rx: Math.PI / 2, seg: 12, seg2: 6 }); b.cyl(0.04, 0.09, 0, 0, 0, D, 'paint', { seg: 8 }); break;
    case 'frame': for (const [x, z, w, d] of [[0, -0.1, 0.26, 0.04], [0, 0.1, 0.26, 0.04], [-0.11, 0, 0.04, 0.24], [0.11, 0, 0.04, 0.24]]) b.box(w, 0.05, d, x, 0, z, W, 'metal'); b.box(0.26, 0.04, 0.04, 0, 0, 0, W, 'metal', { ry: 0.8 }); break;
    case 'motor': b.cyl(0.08, 0.2, 0, 0.08, 0, W, 'paint', { axis: 'x', seg: 10 }); b.box(0.12, 0.04, 0.14, 0, 0, 0, D, 'metal'); b.cyl(0.02, 0.08, 0.13, 0.08, 0, '#c9ced4', 'metal', { axis: 'x' }); b.box(0.06, 0.04, 0.06, 0, 0.16, 0, '#2b2b2b'); break;
    case 'beam': b.box(0.34, 0.03, 0.12, 0, 0, 0, W, 'metal'); b.box(0.34, 0.08, 0.03, 0, 0.03, 0, W, 'metal'); b.box(0.34, 0.03, 0.12, 0, 0.11, 0, W, 'metal'); break;
    case 'drop': b.sphere(0.09, 0, 0.08, 0, W, 'gloss', { sy: 0.85 }); b.cone(0.06, 0.1, 0, 0.12, 0, W, 'gloss'); break;
    case 'flask': b.cyl(0.08, 0.12, 0, 0, 0, W, 'gloss', { seg: 10 }); b.cyl(0.03, 0.08, 0, 0.12, 0, '#dfe6ee', 'gloss', { seg: 8 }); b.cyl(0.035, 0.03, 0, 0.2, 0, '#c8463a', 'paint', { seg: 8 }); break;
    case 'barrel': b.cyl(0.09, 0.24, 0, 0, 0, W, 'metal', { seg: 12 }); b.cyl(0.093, 0.025, 0, 0.06, 0, '#c8463a', 'paint', { seg: 12 }); b.cyl(0.093, 0.025, 0, 0.16, 0, '#c8463a', 'paint', { seg: 12 }); break;
    case 'box': b.box(0.22, 0.17, 0.2, 0, 0, 0, W); b.box(0.06, 0.172, 0.202, 0, 0, 0, '#d9c49a'); break;
    case 'board': b.box(0.26, 0.025, 0.18, 0, 0, 0, W); for (let i = 0; i < 4; i++) b.box(0.04, 0.025, 0.04, -0.08 + i * 0.055, 0.025, -0.03, '#2a2a2a'); b.box(0.06, 0.03, 0.05, 0.07, 0.025, 0.05, '#c9ced4', 'metal'); break;
    case 'battery': b.cyl(0.07, 0.2, 0, 0, 0, W, 'paint', { seg: 10 }); b.cyl(0.071, 0.07, 0, 0, 0, '#2b2b2b', 'paint', { seg: 10 }); b.cyl(0.025, 0.03, 0, 0.2, 0, '#c9ced4', 'metal', { seg: 6 }); break;
    case 'computer': b.box(0.24, 0.16, 0.18, 0, 0, 0, W); b.box(0.2, 0.1, 0.01, 0, 0.03, 0.09, '#5ac8ff', 'glow'); break;
    case 'drone': b.box(0.1, 0.04, 0.1, 0, 0.02, 0, '#2b2b2b'); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; b.box(0.2, 0.025, 0.03, Math.cos(a) * 0.08, 0.02, Math.sin(a) * 0.08, W, 'paint', { ry: -a }); b.cyl(0.05, 0.01, Math.cos(a) * 0.16, 0.05, Math.sin(a) * 0.16, '#c9ced4', 'gloss', { seg: 10 }); } break;
    default: b.box(0.16, 0.16, 0.16, 0, 0, 0, W);
  }
  // merge every material into one geometry (items use one material; detail via vertex colour)
  const parts = b.build().parts[0].geos;
  const list = Object.values(parts);
  const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
  itemGeoCache.set(shape, g);
  return g;
}
