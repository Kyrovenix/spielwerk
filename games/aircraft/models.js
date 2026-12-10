// 3D models of the parts, built from code: lofted fuselages with rounded cross sections,
// wings with a real airfoil, propellers, jet nacelles, wheels, floats and small systems.
// Geometries are cached per part type; the paint colour of each part is a material from a
// small cache. Moving pieces (propellers, control surfaces, gear legs, nozzles) are tagged
// in userData.anim so the flight view can animate them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PART, SECTIONS, fuselageProfile } from './parts.js';

export const DEFAULT_COLORS = {
  cockpit: '#f2f4f7', rumpf: '#f2f4f7', fluegel: '#e9edf2', steuer: '#cfd6df', antrieb: '#3a4250', energie: '#f2f4f7',
  fahrwerk: '#5d6673', nutzlast: '#f2f4f7', system: '#56606e',
};
export const PALETTE = ['#f2f4f7', '#1f2733', '#d8dde4', '#e43d30', '#ff8a1f', '#ffd23a', '#3fbf6f', '#1d8a5a', '#2f7de1', '#163f8c', '#7b4fd6', '#e05a9c', '#8b5a2b', '#9aa3ad'];
export const partColor = (pt) => pt.color || DEFAULT_COLORS[PART[pt.type].cat] || '#dddddd';

// ---------- materials ----------
const matCache = new Map();
export function paint(color) {
  const key = 'p' + color;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.12 }));
  return matCache.get(key);
}
export const MAT = {
  metal: new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.32, metalness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: '#2a2f37', roughness: 0.6, metalness: 0.3 }),
  black: new THREE.MeshStandardMaterial({ color: '#15181d', roughness: 0.5, metalness: 0.2 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.9, metalness: 0 }),
  glass: new THREE.MeshStandardMaterial({ color: '#6f93b4', roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.5, depthWrite: false }),
  window: new THREE.MeshStandardMaterial({ color: '#1c2a3a', roughness: 0.1, metalness: 0.7 }),
  fuel: new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.5, metalness: 0.1 }),
  battery: new THREE.MeshStandardMaterial({ color: '#33c46e', roughness: 0.5, metalness: 0.1 }),
  cargo: new THREE.MeshStandardMaterial({ color: '#c99a2e', roughness: 0.5, metalness: 0.1 }),
  yellow: new THREE.MeshStandardMaterial({ color: '#ffd23a', roughness: 0.5, metalness: 0.1 }),
  red: new THREE.MeshStandardMaterial({ color: '#e43d30', roughness: 0.5, metalness: 0.1 }),
  skin: new THREE.MeshStandardMaterial({ color: '#e0b392', roughness: 0.7 }),
  helmet: new THREE.MeshStandardMaterial({ color: '#f5f7fa', roughness: 0.35, metalness: 0.1 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#fff1c0', emissiveIntensity: 0.4, roughness: 0.2 }),
  hot: new THREE.MeshStandardMaterial({ color: '#2a1d14', emissive: '#ff7b2a', emissiveIntensity: 0, roughness: 0.6 }),
  disc: new THREE.MeshBasicMaterial({ color: '#202428', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
  led: new THREE.MeshStandardMaterial({ color: '#4cf08a', emissive: '#2bd96a', emissiveIntensity: 0.8 }),
};

// ---------- geometry helpers ----------
const geoCache = new Map();
const cached = (key, fn) => { if (!geoCache.has(key)) geoCache.set(key, fn()); return geoCache.get(key); };

// rounded rectangle (superellipse) ring point
function ring(w, h, a, n = 2.6) {
  const c = Math.cos(a), s = Math.sin(a);
  return [Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (w / 2), Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * (h / 2)];
}

// lofted body along z from z0 to z1; prof(t) -> {w, h, y}; seg segments around, rows along
function loft(prof, z0, z1, rows, seg = 28, caps = true, a0 = 0, a1 = Math.PI * 2, scale = 1) {
  const pos = [], idx = [];
  const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
  const cols = full ? seg : seg + 1;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows, z = z0 + (z1 - z0) * t, p = prof(t);
    for (let i = 0; i < cols; i++) {
      const a = a0 + ((a1 - a0) * i) / seg;
      const [x, y] = ring(p.w * scale, p.h * scale, a);
      pos.push(x, y + p.y, z);
    }
  }
  for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) {
    const a = r * cols + i, b = r * cols + ((i + 1) % cols), c = (r + 1) * cols + i, d = (r + 1) * cols + ((i + 1) % cols);
    idx.push(a, b, c, b, d, c);
  }
  if (caps && full) {
    for (const [r, flip] of [[0, true], [rows, false]]) {
      const p = prof(r / rows), z = z0 + (z1 - z0) * (r / rows);
      const ci = pos.length / 3;
      pos.push(0, p.y, z);
      for (let i = 0; i < seg; i++) { const a = r * cols + i, b = r * cols + ((i + 1) % cols); if (flip) idx.push(ci, b, a); else idx.push(ci, a, b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// NACA 4-digit airfoil: returns upper and lower points (x 0..1 along chord, y)
function airfoil(m, p, t, n = 18) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const b = (i / n) * Math.PI, x = (1 - Math.cos(b)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc = 0, dy = 0;
    if (m > 0) {
      if (x < p) { yc = (m / (p * p)) * (2 * p * x - x * x); dy = ((2 * m) / (p * p)) * (p - x); }
      else { yc = (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x); dy = ((2 * m) / ((1 - p) ** 2)) * (p - x); }
    }
    const th = Math.atan(dy);
    up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]);
    lo.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  return { up, lo };
}

// wing along +x: root at x=0, chord along z (leading edge at -cr/2), thickness ratio from thick/cr
function wingGeo(W, sym) {
  const tr = W.thick / W.cr;
  const af = airfoil(sym || W.a0 >= 0 ? 0 : 0.03, 0.4, tr);
  const pts = [...af.up.slice().reverse(), ...af.lo.slice(1)];
  const rows = 6, cols = pts.length;
  const pos = [], idx = [];
  for (let r = 0; r <= rows; r++) {
    const f = r / rows, c = W.cr + (W.ct - W.cr) * f, le = -W.cr / 2 + W.sweep * f, x = W.span * f;
    for (const [px, py] of pts) pos.push(x, py * c, le + px * c);
  }
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols - 1; i++) {
    const a = r * cols + i, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // tip and root caps
  for (const [r, flip] of [[0, true], [rows, false]]) {
    const base = r * cols, n = (cols - 1) / 2;
    for (let i = 0; i < n; i++) {
      const a = base + i, b = base + i + 1, c = base + cols - 1 - i, d = base + cols - 2 - i;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// thin control surface: span along x centred, hinge at z = 0, trailing edge at z = chord
function ctrlGeo(C) {
  const pos = [], idx = [];
  const n = 6, th = 0.075;
  const prof = [];
  for (let i = 0; i <= n; i++) { const t = i / n; prof.push([t * C.chord, th * (1 - t) * 0.5 + 0.004]); }
  const pts = [...prof.map(([z, y]) => [z, y]).reverse(), ...prof.slice(1).map(([z, y]) => [z, -y])];
  for (const x of [-C.span / 2, C.span / 2]) for (const [z, y] of pts) pos.push(x, y, z);
  const cols = pts.length;
  for (let i = 0; i < cols - 1; i++) { const a = i, b = i + 1, c = cols + i, d = c + 1; idx.push(a, c, b, b, c, d); }
  for (const [base, flip] of [[0, false], [cols, true]]) for (let i = 1; i < cols - 1; i++) { if (flip) idx.push(base, base + i, base + i + 1); else idx.push(base, base + i + 1, base + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function lathe(points, seg = 22) { return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y)), seg); }
// lathe along -z (forward): profile [radius, z]
function latheZ(points, seg = 22) { const g = lathe(points.map(([r, z]) => [r, -z]).reverse(), seg); g.rotateX(-Math.PI / 2); return g; }

function mesh(geo, mat, parent, pos, rot, scale) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d) => cached(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (r1, r2, h, s = 14) => cached(`cyl${r1}|${r2}|${h}|${s}`, () => new THREE.CylinderGeometry(r1, r2, h, s));
const sph = (r, s = 16) => cached(`sph${r}|${s}`, () => new THREE.SphereGeometry(r, s, Math.max(8, s / 2)));

// ---------- the part builders ----------
function fuselage(T, g, col) {
  const prof = (t) => fuselageProfile(T, t);
  const rows = T.shape || T.nose ? 18 : 2;
  const key = 'fus' + T.id;
  if (T.shape === 'truss') return truss(T, g, col);
  mesh(cached(key, () => loft(prof, -T.len / 2, T.len / 2, rows)), paint(col), g);
  const S = SECTIONS[T.section];
  // canopy and windows
  if (T.cockpit) {
    if (T.id === 'cockpit_s' || T.id === 'cockpit_jet') {
      const L = T.id === 'cockpit_s' ? 1.25 : 1.6, z = T.id === 'cockpit_s' ? -0.1 : 0.35;
      const c = mesh(sph(0.5, 24), MAT.glass, g, [0, S.h * 0.38, z], null, [S.w * 0.78, T.id === 'cockpit_s' ? 0.76 : 0.8, L]);
      c.castShadow = false;
      pilot(g, [0, S.h * 0.3, z + 0.15], 0.9);
    } else {
      // windscreen band over the nose
      const t0 = T.id === 'cockpit_l' ? 0.3 : 0.28, t1 = t0 + 0.12;
      const z0 = -T.len / 2 + T.len * t0, z1 = -T.len / 2 + T.len * t1;
      mesh(cached(key + 'ws', () => loft((t) => prof(t0 + (t1 - t0) * t), z0, z1, 3, 28, false, Math.PI * 0.18, Math.PI * 0.82, 1.012)), MAT.window, g);
      for (const sx of [-1, 1]) {
        const zz = z1 + 0.25;
        const p = prof((zz + T.len / 2) / T.len);
        mesh(box(0.04, S.h * 0.16, 0.45), MAT.window, g, [sx * (p.w / 2 - 0.005), p.y + p.h * 0.22, zz]);
      }
    }
  }
  if (T.stripe === 'fuel' || T.stripe === 'battery') {
    mesh(cached(key + 'st', () => loft((t) => prof(0.45 + 0.1 * t), -T.len * 0.05, T.len * 0.05, 1, 28, false, 0, Math.PI * 2, 1.01)), T.stripe === 'fuel' ? MAT.fuel : MAT.battery, g);
    if (T.stripe === 'fuel') mesh(cyl(0.08, 0.08, 0.04), MAT.dark, g, [S.w * 0.18, S.h / 2, 0]);
  }
  if (T.stripe === 'cargo') {
    for (const sx of [-1, 1]) {
      mesh(box(0.03, S.h * 0.62, T.len * 0.62), MAT.cargo, g, [sx * (S.w / 2 + 0.003), -S.h * 0.03, 0]);
      mesh(box(0.035, S.h * 0.55, T.len * 0.55), paint(col), g, [sx * (S.w / 2 + 0.008), -S.h * 0.03, 0]);
    }
  }
  if (T.stripe === 'windows') {
    const n = Math.max(2, Math.floor(T.len / 0.62));
    for (const sx of [-1, 1]) for (let i = 0; i < n; i++) {
      const z = -T.len / 2 + (i + 0.5) * (T.len / n);
      mesh(box(0.03, S.h * 0.13, 0.26), MAT.window, g, [sx * (S.w / 2 - 0.004), S.h * 0.14, z]);
    }
  }
  if (T.shape === 'tail') {
    // small tail light
    const p = prof(1);
    mesh(sph(0.05, 8), MAT.lamp, g, [0, p.y, T.len / 2]);
  }
}

function truss(T, g, col) {
  const S = SECTIONS[T.section], w = S.w / 2 - 0.03, h = S.h / 2 - 0.03, L = T.len;
  const tube = paint(col);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) mesh(cyl(0.03, 0.03, L, 8), tube, g, [sx * w, sy * h, 0], [Math.PI / 2, 0, 0]);
  const n = 3;
  for (let i = 0; i <= n; i++) {
    const z = -L / 2 + (i * L) / n;
    mesh(box(w * 2, 0.04, 0.04), tube, g, [0, h, z]); mesh(box(w * 2, 0.04, 0.04), tube, g, [0, -h, z]);
    mesh(box(0.04, h * 2, 0.04), tube, g, [w, 0, z]); mesh(box(0.04, h * 2, 0.04), tube, g, [-w, 0, z]);
    if (i < n) {
      const d = Math.hypot(L / n, h * 2), a = Math.atan2(h * 2, L / n);
      for (const sx of [-1, 1]) mesh(cyl(0.018, 0.018, d, 6), tube, g, [sx * w, 0, z + L / n / 2], [Math.PI / 2 - a * (i % 2 ? 1 : -1), 0, 0]);
    }
  }
  // end plates so other parts have something to sit on
  for (const z of [-L / 2, L / 2]) mesh(box(w * 2 + 0.06, h * 2 + 0.06, 0.03), MAT.dark, g, [0, 0, z]);
}

function pilot(g, at, s = 1) {
  mesh(sph(0.13 * s, 12), MAT.helmet, g, [at[0], at[1] + 0.12 * s, at[2]]);
  mesh(cyl(0.16 * s, 0.2 * s, 0.32 * s, 10), MAT.dark, g, [at[0], at[1] - 0.1 * s, at[2] + 0.05]);
}

function wing(T, g, col) {
  const W = T.wing;
  const geo = cached('wing' + T.id, () => {
    const gg = wingGeo(W, T.vertical || W.a0 === 0);
    if (T.vertical) gg.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
    return gg;
  });
  if (W.allMoving) {
    // all-moving surface: pivots around a spar at 30 % of the root chord
    const piv = new THREE.Group();
    piv.position.set(0, 0, -W.cr / 2 + W.cr * 0.3);
    g.add(piv);
    const m = mesh(geo, paint(col), piv);
    m.position.z = -(-W.cr / 2 + W.cr * 0.3);
    piv.userData.anim = 'allmoving';
    g.userData.anims = [piv];
  } else mesh(geo, paint(col), g);
  // tip light on main wings
  if (!T.vertical && W.span > 2) mesh(sph(0.05, 8), MAT.lamp, g, [W.span + 0.02, 0, -W.cr / 2 + W.sweep + W.ct * 0.15]);
}

function control(T, g, col) {
  const C = T.control;
  const piv = new THREE.Group();
  g.add(piv);
  mesh(cached('ctl' + T.id, () => ctrlGeo(C)), C.role === 'flap' ? MAT.metal : paint(col), piv);
  piv.userData.anim = 'ctrl';
  g.userData.anims = [piv];
}

function engine(T, g, col) {
  const E = T.engine, L = E.len, R = E.dia / 2;
  const cowl = paint(col);
  if (E.type === 'jet') {
    // nacelle with intake lip, fan face and nozzle
    const fan = E.fan;
    mesh(cached('jet' + T.id, () => latheZ([[R * 0.86, -L / 2], [R, -L / 2 + 0.08], [R, -L / 2 + 0.3], [R * 0.98, 0], [R * 0.86, L / 2 - 0.25], [R * 0.72, L / 2]], 26)), cowl, g);
    const lip = mesh(cached('jetlip' + T.id, () => new THREE.TorusGeometry(R * 0.9, R * 0.08, 8, 26)), MAT.metal, g, [0, 0, -L / 2 + 0.02]);
    lip.castShadow = false;
    mesh(cyl(R * 0.85, R * 0.85, 0.05, 24), MAT.black, g, [0, 0, -L / 2 + 0.25], [Math.PI / 2, 0, 0]);
    const spin = new THREE.Group();
    spin.position.set(0, 0, -L / 2 + 0.2);
    g.add(spin);
    mesh(cached('jetspin' + T.id, () => latheZ([[0.001, -R * 0.35], [R * 0.25, 0], [R * 0.28, 0.06]], 14)), MAT.metal, spin);
    for (let i = 0; i < (fan ? 18 : 12); i++) {
      const b = mesh(box(R * 0.75, 0.02, 0.1), MAT.dark, spin, [Math.cos((i / (fan ? 18 : 12)) * Math.PI * 2) * R * 0.45, Math.sin((i / (fan ? 18 : 12)) * Math.PI * 2) * R * 0.45, 0.02], [0.5, 0, (i / (fan ? 18 : 12)) * Math.PI * 2]);
      b.castShadow = false;
    }
    spin.userData.anim = 'fan';
    const noz = new THREE.Group();
    noz.position.set(0, 0, L / 2 - 0.05);
    g.add(noz);
    mesh(cached('noz' + T.id, () => latheZ([[R * 0.74, 0], [R * 0.62, 0.35], [R * 0.58, 0.45]], 20)), MAT.metal, noz);
    const glow = mesh(cyl(R * 0.5, R * 0.5, 0.02, 18), MAT.hot.clone(), noz, [0, 0, 0.3], [Math.PI / 2, 0, 0]);
    glow.userData.anim = 'glow';
    glow.castShadow = false;
    noz.userData.anim = E.tilt ? 'nozzle' : 'exhaust';
    g.userData.anims = [spin, noz, glow];
    if (E.tilt) mesh(box(R * 1.2, R * 0.3, L * 0.5), MAT.dark, g, [0, -R * 0.75, 0]);
    return;
  }
  // propeller engines: cowling, spinner, blades
  const turbo = E.type === 'turboprop', elec = E.type === 'electric';
  mesh(cached('cowl' + T.id, () => latheZ(turbo
    ? [[R * 0.55, -L / 2], [R * 0.85, -L / 2 + 0.25], [R, -L / 2 + 0.6], [R * 0.95, L / 4], [R * 0.6, L / 2]]
    : elec ? [[R * 0.7, -L / 2], [R, -L / 2 + 0.15], [R * 0.98, L / 4], [R * 0.75, L / 2]]
      : [[R * 0.78, -L / 2], [R, -L / 2 + 0.18], [R, L / 5], [R * 0.86, L / 2]], 24)), cowl, g);
  if (!elec) {
    // air intake and exhaust stubs
    mesh(box(R * 0.5, R * 0.25, 0.2), MAT.black, g, [0, -R * 0.82, -L / 2 + 0.12]);
    for (const sx of [-1, 1]) mesh(cyl(0.035, 0.04, 0.16, 8), MAT.metal, g, [sx * R * 0.8, -R * 0.5, L / 6], [0.4, 0, sx * 0.5]);
  } else mesh(box(0.06, 0.02, L * 0.6), MAT.battery, g, [R * 0.9, 0, 0]);
  const prop = new THREE.Group();
  prop.position.set(0, 0, -L / 2 - 0.08);
  g.add(prop);
  mesh(cached('spinner' + T.id, () => latheZ([[0.001, -R * 0.75], [R * 0.32, -R * 0.4], [R * 0.48, -0.02], [R * 0.48, 0.05]], 18)), elec ? MAT.metal : MAT.dark, prop);
  const n = E.blades, rp = E.prop / 2;
  for (let i = 0; i < n; i++) {
    const hub = new THREE.Group();
    hub.rotation.z = (i / n) * Math.PI * 2;
    prop.add(hub);
    const b = mesh(cached('blade' + T.id, () => {
      const gg = new THREE.BoxGeometry(0.11 * Math.max(1, rp / 0.9), rp * 0.92, 0.035);
      gg.translate(0, rp * 0.5, 0);
      // taper the blade towards the tip
      const pa = gg.attributes.position;
      for (let k = 0; k < pa.count; k++) { const y = pa.getY(k) / rp; pa.setX(k, pa.getX(k) * (1.15 - 0.6 * y)); }
      gg.computeVertexNormals();
      return gg;
    }), MAT.black, hub, null, [0, 0.3, 0]);
    b.castShadow = true;
    mesh(box(0.115 * Math.max(1, rp / 0.9), rp * 0.08, 0.04), MAT.yellow, hub, [0, rp * 0.93, 0], [0, 0.3, 0]);
  }
  prop.userData.anim = 'prop';
  const disc = mesh(cached('disc' + T.id, () => new THREE.CircleGeometry(rp, 36)), MAT.disc, g, [0, 0, -L / 2 - 0.1]);
  disc.rotation.y = Math.PI; disc.visible = false; disc.castShadow = false; disc.receiveShadow = false;
  disc.userData.anim = 'disc';
  g.userData.anims = [prop, disc];
}

function gear(T, g, col) {
  const G = T.gear;
  const leg = new THREE.Group();
  g.add(leg);
  leg.userData.anim = G.retract ? 'retract' : 'leg';
  if (G.type === 'float') {
    for (const z of [-G.len * 0.22, G.len * 0.2]) mesh(cyl(0.035, 0.035, G.strut, 8), MAT.metal, leg, [0, -G.strut / 2, z]);
    mesh(cached('float' + T.id, () => {
      const prof = (t) => {
        const nose = Math.min(1, t / 0.22), tail = t > 0.6 ? 1 - (t - 0.6) / 0.4 * 0.75 : 1;
        const k = Math.sqrt(Math.max(0, 1 - (1 - nose) ** 2)) * tail;
        return { w: G.dia * Math.max(0.12, k), h: G.dia * Math.max(0.12, k) * (t > 0.6 ? 0.85 : 1), y: t > 0.6 ? (t - 0.6) * 0.3 : 0 };
      };
      return loft(prof, -G.len / 2, G.len / 2, 16, 18);
    }), paint(col), leg, [0, -G.strut - G.dia / 2, 0]);
    mesh(box(G.dia * 0.12, 0.02, G.len * 0.9), MAT.red, leg, [0, -G.strut - G.dia * 0.02, 0]);
    g.userData.anims = [leg];
    return;
  }
  if (G.type === 'skid') {
    for (const z of [-G.len * 0.25, G.len * 0.25]) mesh(cyl(0.03, 0.03, G.strut, 8), MAT.metal, leg, [0, -G.strut / 2, z], [z > 0 ? -0.2 : 0.2, 0, 0]);
    mesh(box(0.18, 0.04, G.len), paint(col), leg, [0, -G.strut - 0.02, 0]);
    mesh(box(0.18, 0.04, 0.35), paint(col), leg, [0, -G.strut + 0.06, -G.len / 2 - 0.12], [-0.5, 0, 0]);
    g.userData.anims = [leg];
    return;
  }
  // wheel leg
  const r = G.r, s = G.strut;
  const upper = mesh(cyl(0.05 + r * 0.08, 0.05 + r * 0.08, s * 0.6, 10), paint(col), leg, [0, -s * 0.3, 0]);
  const lower = new THREE.Group();
  lower.position.set(0, -s * 0.6, 0);
  leg.add(lower);
  mesh(cyl(0.035 + r * 0.06, 0.035 + r * 0.06, s * 0.45, 10), MAT.metal, lower, [0, -s * 0.2, 0]);
  lower.userData.anim = 'shock';
  const wheelSet = new THREE.Group();
  wheelSet.position.set(0, -s, 0);
  leg.add(wheelSet);
  const wx = G.dual ? [-0.32, 0.32] : [0];
  const tire = cached('tire' + T.id, () => { const gg = new THREE.TorusGeometry(r * 0.72, r * 0.28, 10, 22); gg.rotateY(Math.PI / 2); return gg; });
  const hubG = cyl(r * 0.5, r * 0.5, 0.12 + r * 0.1, 14);
  const wheels = new THREE.Group();
  wheelSet.add(wheels);
  wheels.userData.anim = 'wheel';
  for (const x of wx) {
    const spinG = new THREE.Group();
    spinG.position.x = x;
    wheels.add(spinG);
    mesh(tire, MAT.rubber, spinG);
    mesh(hubG, MAT.metal, spinG, null, [0, 0, Math.PI / 2]);
  }
  if (!G.dual) mesh(box(0.05, r * 0.9, 0.06), MAT.metal, wheelSet, [0.1 + r * 0.15, r * 0.35, 0]);
  if (G.steer && !G.retract) mesh(box(0.12, 0.05, 0.22), MAT.dark, leg, [0, -0.08, 0.05]);
  void upper;
  wheelSet.userData.anim = G.steer ? 'steer' : 'axle';
  g.userData.anims = [leg, lower, wheelSet, wheels];
}

function pod(T, g, col) {
  const P = T.pod, R = P.dia / 2, L = P.len;
  mesh(cached('pod' + T.id, () => latheZ([[0.001, -L / 2], [R * 0.6, -L / 2 + 0.12], [R, -L / 2 + 0.45], [R, L / 2 - 0.5], [R * 0.4, L / 2 - 0.05], [0.001, L / 2]], 18)), paint(col), g);
  mesh(box(0.05, 0.08, L * 0.5), MAT.metal, g, [0, R + 0.02, 0]);
  if (T.battery) mesh(cached('podband' + T.id, () => latheZ([[R * 1.01, -0.1], [R * 1.01, 0.1]], 18)), MAT.battery, g);
  else mesh(cached('podband' + T.id, () => latheZ([[R * 1.01, -0.08], [R * 1.01, 0.08]], 18)), MAT.fuel, g, [0, 0, -L * 0.2]);
}

function system(T, g, col) {
  const [mn, mx] = T.box, w = mx[0] - mn[0], h = mx[1] - mn[1], d = mx[2] - mn[2];
  const cy = (mn[1] + mx[1]) / 2, cz = (mn[2] + mx[2]) / 2;
  switch (T.kind) {
    case 'seat': {
      mesh(box(0.55, 0.12, 0.6), MAT.dark, g, [0, 0.06, 0]);
      mesh(box(0.55, 0.7, 0.1), MAT.dark, g, [0, 0.42, 0.3], [-0.15, 0, 0]);
      mesh(box(0.6, 0.06, 0.7), paint(col), g, [0, 0.0, 0]);
      pilot(g, [0, 0.55, 0.1], 1);
      const ws = mesh(box(0.5, 0.28, 0.02), MAT.glass, g, [0, 0.38, -0.38], [-0.4, 0, 0]);
      ws.castShadow = false;
      break;
    }
    case 'strut':
      mesh(cyl(0.035, 0.035, 1.2, 8), paint(col), g, [0, 0.6, 0]);
      for (const y of [0.02, 1.18]) mesh(box(0.2, 0.04, 0.2), MAT.metal, g, [0, y, 0]);
      break;
    case 'chute':
      mesh(box(w, h * 0.7, d), MAT.dark, g, [0, h * 0.35, 0]);
      mesh(box(w * 0.9, h * 0.3, d * 0.9), MAT.fuel, g, [0, h * 0.82, 0]);
      break;
    case 'camera': {
      mesh(box(w, h * 0.6, d), MAT.dark, g, [0, -h * 0.3, cz]);
      const lens = new THREE.Group();
      lens.position.set(0, -h * 0.55, cz);
      lens.rotation.x = (T.cam.pitch * Math.PI) / 180;
      g.add(lens);
      mesh(cyl(0.07, 0.08, 0.14, 14), MAT.black, lens, [0, 0, -0.08], [Math.PI / 2, 0, 0]);
      mesh(cyl(0.055, 0.055, 0.01, 14), MAT.glass, lens, [0, 0, -0.155], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'sensor':
      mesh(cached('sensorpod', () => latheZ([[0.001, -0.35], [0.12, -0.2], [0.16, 0], [0.12, 0.3], [0.04, 0.35]], 14)), paint(col), g, [0, 0.12, 0]);
      mesh(cyl(0.01, 0.01, 0.4, 6), MAT.metal, g, [0, 0.3, 0.1]);
      mesh(sph(0.03, 8), MAT.red, g, [0, 0.5, 0.1]);
      break;
    case 'light':
      mesh(cyl(0.11, 0.08, 0.2, 14), MAT.dark, g, [0, 0, -0.06], [Math.PI / 2, 0, 0]);
      { const l = mesh(cyl(0.1, 0.1, 0.02, 14), MAT.lamp.clone(), g, [0, 0, -0.17], [Math.PI / 2, 0, 0]); l.userData.anim = 'lamp'; g.userData.anims = [l]; }
      break;
    case 'airbrake': {
      const piv = new THREE.Group();
      piv.position.set(0, 0, -d / 2);
      g.add(piv);
      mesh(box(0.05, h, d), paint(col), piv, [0, 0, d / 2]);
      piv.userData.anim = 'airbrake';
      g.userData.anims = [piv];
      break;
    }
    case 'rcs':
      mesh(box(w * 0.8, h * 0.8, d * 0.8), MAT.dark, g, [0, 0, 0]);
      for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]) mesh(cyl(0.04, 0.06, 0.08, 8), MAT.metal, g, [x * w * 0.45, y * h * 0.45, z], [y ? 0 : 0, 0, x ? Math.PI / 2 : 0]);
      break;
    default: {
      // electronics boxes and ballast
      const isBallast = T.id === 'ballast';
      mesh(box(w, h, d), isBallast ? MAT.dark : paint(col), g, [0, cy, cz]);
      if (!isBallast) {
        mesh(box(w * 0.7, 0.01, d * 0.5), MAT.window, g, [0, mx[1] + 0.003, cz]);
        mesh(sph(0.025, 8), T.id === 'fbw' ? MAT.red : T.id === 'autopilot' ? MAT.yellow : MAT.led, g, [w * 0.3, mx[1] + 0.01, cz + d * 0.3]);
      } else mesh(box(w * 0.6, 0.01, d * 0.4), MAT.yellow, g, [0, mx[1] + 0.003, cz]);
    }
  }
}

// builds the group of one part type (local frame); color: paint colour
export function buildPart(type, color) {
  const T = PART[type];
  const g = new THREE.Group();
  g.userData.type = type;
  const col = color || DEFAULT_COLORS[T.cat];
  if (T.kind === 'fuselage') fuselage(T, g, col);
  else if (T.kind === 'wing') wing(T, g, col);
  else if (T.kind === 'control') control(T, g, col);
  else if (T.kind === 'engine') engine(T, g, col);
  else if (T.kind === 'gear') gear(T, g, col);
  else if (T.kind === 'pod') pod(T, g, col);
  else system(T, g, col);
  return g;
}

// places a part group according to a design part (position, rotation, mirror)
export function applyTransform(obj, pt) {
  obj.position.set(pt.p[0], pt.p[1], pt.p[2]);
  obj.quaternion.set(pt.q[0], pt.q[1], pt.q[2], pt.q[3]);
  obj.scale.set(pt.m ? -1 : 1, 1, 1);
}

// whole aircraft: one group per part, keyed by part id
export function buildAircraft(design) {
  const root = new THREE.Group();
  const byId = new Map();
  for (const pt of design.parts) {
    const g = buildPart(pt.type, partColor(pt));
    applyTransform(g, pt);
    g.userData.partId = pt.id;
    root.add(g);
    byId.set(pt.id, g);
  }
  root.userData.parts = byId;
  return root;
}

// merges the static meshes of a part group by material (fewer draw calls in flight)
export function mergeStatic(g) {
  const animated = new Set();
  g.traverse((o) => { if (o.userData.anim) o.traverse((c) => animated.add(c)); });
  const groups = new Map();
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const list = [];
  g.traverse((o) => { if (o.isMesh && !animated.has(o) && !o.material.transparent) list.push(o); });
  for (const m of list) {
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (!groups.has(m.material)) groups.set(m.material, []);
    groups.get(m.material).push(geo);
    m.parent.remove(m);
  }
  for (const [mat, geos] of groups) {
    const merged = mergeGeometries(geos, false);
    for (const x of geos) x.dispose();
    if (!merged) continue;
    const mm = new THREE.Mesh(merged, mat);
    mm.castShadow = true; mm.receiveShadow = true;
    mm.userData.merged = true;
    g.add(mm);
  }
}

// disposes geometries that are not shared through the cache
export function disposeGroup(g) {
  g.traverse((o) => { if (o.isMesh && o.userData.merged) o.geometry.dispose(); });
}

// transparent ghost copy for placement previews
const ghostMats = { ok: new THREE.MeshBasicMaterial({ color: '#3fd18b', transparent: true, opacity: 0.45, depthWrite: false }), bad: new THREE.MeshBasicMaterial({ color: '#ff5a4a', transparent: true, opacity: 0.45, depthWrite: false }) };
export function ghostify(g) {
  g.traverse((o) => { if (o.isMesh) { o.material = ghostMats.ok; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 5; } });
  g.userData.ghost = true;
  return g;
}
export function setGhost(g, ok) { const m = ok ? ghostMats.ok : ghostMats.bad; g.traverse((o) => { if (o.isMesh) o.material = m; }); }

// highlight a part by tinting its materials (clones, restored by unhighlight)
export function highlight(g, color = '#ffd23a', k = 0.35) {
  g.traverse((o) => {
    if (!o.isMesh || o.userData.orig) return;
    o.userData.orig = o.material;
    const m = o.material.clone();
    if (m.emissive) { m.emissive = new THREE.Color(color); m.emissiveIntensity = k; }
    o.material = m;
  });
}
export function unhighlight(g) {
  g.traverse((o) => { if (o.isMesh && o.userData.orig) { o.material.dispose(); o.material = o.userData.orig; delete o.userData.orig; } });
}

// small preview images of every part for the catalogue
export function renderIcons(renderer, types, size = 96, env = null) {
  const scene = new THREE.Scene();
  if (env) scene.environment = env;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  scene.add(new THREE.HemisphereLight('#ffffff', '#4a5568', 0.9));
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  sun.position.set(3, 5, 2);
  scene.add(sun);
  const rt = new THREE.WebGLRenderTarget(size * 2, size * 2);
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const out = {};
  const buf = new Uint8Array(size * 2 * size * 2 * 4);
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size * 2, size * 2);
  const big = document.createElement('canvas');
  big.width = size * 2; big.height = size * 2;
  const bctx = big.getContext('2d');
  const prevTone = renderer.toneMapping;
  for (const type of types) {
    const g = buildPart(type);
    scene.add(g);
    const b = new THREE.Box3().setFromObject(g);
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const r = s.length() * 0.5 + 0.02;
    const dist = (r / Math.sin((15 * Math.PI) / 180)) * 1.02;
    const dir = new THREE.Vector3(1.5, 1.05, 1.85).normalize();
    cam.position.set(c.x + dir.x * dist, c.y + dir.y * dist, c.z + dir.z * dist);
    cam.lookAt(c);
    cam.updateProjectionMatrix();
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size * 2, size * 2, buf);
    // flip vertically
    for (let y = 0; y < size * 2; y++) img.data.set(buf.subarray((size * 2 - 1 - y) * size * 8, (size * 2 - y) * size * 8), y * size * 8);
    bctx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(big, 0, 0, size, size);
    out[type] = canvas.toDataURL('image/png');
    scene.remove(g);
  }
  renderer.setRenderTarget(null);
  renderer.toneMapping = prevTone;
  rt.dispose();
  return out;
}
