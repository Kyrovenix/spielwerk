// The station's own security robots, gone rogue: drones, walkers, ticks, the heavy, the
// sentinel with its laser, the mender that repairs the others and, every fifth wave, the
// station's snowcat. They follow flow fields toward the player, keep their preferred
// distance, strafe and fire projectiles you can see coming and dodge. Destroyed robots
// leave burning wrecks for a while.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FlowGrid } from './nav.js';
import { GATES, ARENA } from './world.js';

export const TYPES = {
  drone: {
    name: 'Späher', hp: 45, speed: 6.4, r: 0.6, fly: true, alt: 2.6, range: [7, 20], fire: 2.0, tele: 0.45,
    bolt: { speed: 24, dmg: 7, r: 0.16, color: '#ff5a2a' }, score: 100, color: '#e9ebee', bound: 1.0,
  },
  walker: {
    name: 'Läufer', hp: 120, speed: 3.3, r: 0.6, range: [6, 26], fire: 2.4, tele: 0.5, burst: 3, gap: 0.13,
    bolt: { speed: 30, dmg: 7, r: 0.14, color: '#ff8a2a' }, score: 150, color: '#d9dce1', bound: 1.6,
  },
  tick: {
    name: 'Zecke', hp: 32, speed: 8.4, r: 0.45, melee: { range: 1.9, dmg: 20, blast: 2.8 }, score: 80, color: '#2d3036', bound: 0.8,
  },
  heavy: {
    name: 'Brecher', hp: 560, speed: 2.0, r: 1.25, range: [9, 42], fire: 3.8, tele: 0.95,
    rocket: { speed: 15, dmg: 34, splash: 4.4, r: 0.24 }, score: 500, color: '#cdd1d7', bound: 2.2, mass: 3,
  },
  sentinel: {
    name: 'Wächter', hp: 170, speed: 4.4, r: 0.75, fly: true, alt: 8.5, score: 250, color: '#e4e7eb', bound: 1.1,
    laser: { charge: 1.7, dmg: 30, speed: 120, cool: 3.4, track: 2.3 },
  },
  mender: {
    name: 'Mechaniker', hp: 70, speed: 5.6, r: 0.55, fly: true, alt: 4.6, score: 150, color: '#e8eaec', bound: 0.9,
    heal: 40, healRange: 17,
  },
  groomer: {
    name: 'Pistenraupe', hp: 2600, speed: 3.3, r: 2.05, score: 3000, color: '#c8402a', bound: 4.2, boss: true, mass: 12,
    range: [0, 42], fire: 2.6, tele: 0.45, burst: 5, gap: 0.11, turretHp: 520,
    bolt: { speed: 30, dmg: 6, r: 0.15, color: '#ffb02a' }, ram: { dmg: 42, speed: 15.5 },
  },
};

const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V();

// closest distance between segments p1-q1 and p2-q2 (Ericson 5.1.9)
function segSegDist(p1, q1, p2, q2) {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-9) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
      s = den !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
      else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const cx = p1.x + d1x * s - (p2.x + d2x * t), cy = p1.y + d1y * s - (p2.y + d2y * t), cz = p1.z + d1z * s - (p2.z + d2z * t);
  return Math.sqrt(cx * cx + cy * cy + cz * cz);
}

// ray against sphere: distance along the ray or -1
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tc = lx * dx + ly * dy + lz * dz;
  const d2 = lx * lx + ly * ly + lz * lz - tc * tc;
  if (d2 > r * r) return -1;
  const th = Math.sqrt(r * r - d2);
  const t = tc - th;
  return t >= 0 ? t : tc + th >= 0 ? 0 : -1;
}

// ---------- models ----------
// Each type is built once: parts are merged per moving node and material, so a robot is a
// handful of draw calls and spawning one only creates groups and meshes, no geometry.
const rbox = (w, h, d, r = 0.04, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const cyl = (r0, r1, h, s = 12) => new THREE.CylinderGeometry(r0, r1, h, s);
const sph = (r, ws = 16, hs = 10) => new THREE.SphereGeometry(r, ws, hs);

function glowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeShared(Q, env) {
  const std = (c, r, m, o = {}) => (Q.low
    ? new THREE.MeshLambertMaterial({ color: c, ...o })
    : new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMap: env || null, envMapIntensity: 0.9, ...o }));
  const hdr = Q.bloom ? 2.6 : 1.25;
  return {
    dark: std('#262a30', 0.55, 0.55),
    metal: std('#9aa1aa', 0.3, 0.85),
    orange: std('#e2702a', 0.45, 0.25),
    glass: std('#14202c', 0.12, 0.7),
    eye: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3020').multiplyScalar(hdr) }),
    core: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa12a').multiplyScalar(hdr) }),
    void: new THREE.MeshBasicMaterial({ color: '#050608' }),
    rotor: new THREE.MeshBasicMaterial({ color: '#1b1d21', transparent: true, opacity: 0.32, depthWrite: false }),
    glowRed: new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#ff3a24').multiplyScalar(Q.bloom ? 1.6 : 1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    glowAmber: new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#ff9a2a').multiplyScalar(Q.bloom ? 1.6 : 1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    glowGreen: new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#3dff8a').multiplyScalar(Q.bloom ? 1.6 : 1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    glowWarm: new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#fff1c8').multiplyScalar(Q.bloom ? 1.6 : 1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    heal: new THREE.MeshBasicMaterial({ color: new THREE.Color('#3dff8a').multiplyScalar(hdr) }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d8').multiplyScalar(hdr) }),
    burnt: std('#2a2624', 0.95, 0.2),
    body: (c) => std(c, 0.38, 0.5),
  };
}

// Model specs. b.node(name, parent, x, y, z) adds a moving part, b.add(node, mat, geo, x, y, z, rx, ry, rz, shadow)
// puts geometry on it, b.glow(node, mat, size, x, y, z) a glow sprite.
const SPECS = {
  sentinel(b) {
    const oct = Math.PI / 8;
    b.add('root', 'body', cyl(0.42, 0.34, 0.95, 8), 0, 0, 0, 0, oct, 0, true);
    b.add('root', 'dark', cyl(0.445, 0.445, 0.12, 8), 0, 0.3, 0, 0, oct, 0);
    b.add('root', 'orange', cyl(0.43, 0.41, 0.08, 8), 0, -0.2, 0, 0, oct, 0);
    b.add('root', 'metal', new THREE.ConeGeometry(0.33, 0.42, 8).rotateX(Math.PI), 0, -0.68, 0, 0, oct, 0);
    b.add('root', 'dark', sph(0.3, 16, 10).scale(1, 0.5, 1), 0, 0.47, 0);
    b.add('root', 'metal', cyl(0.012, 0.012, 0.7, 5), 0.13, 0.85, 0.1);
    b.add('root', 'metal', cyl(0.012, 0.012, 0.45, 5), -0.15, 0.72, 0.12);
    b.add('root', 'dark', cyl(0.21, 0.26, 0.32, 16).rotateX(Math.PI / 2), 0, 0.05, -0.42);
    b.node('eye', 'root', 0, 0.05, -0.6);
    b.add('eye', 'dark', new THREE.TorusGeometry(0.17, 0.035, 8, 24), 0, 0, 0.01);
    b.add('eye', 'eye', sph(0.14, 16, 10).scale(1, 1, 0.55), 0, 0, 0);
    b.glow('eye', 'glowRed', 0.85, 0, 0, -0.06);
    [-1, 1].forEach((s, i) => {
      b.add('root', 'dark', rbox(0.5, 0.06, 0.1, 0.02), 0.62 * s, 0.05, 0);
      b.add('root', 'body', new THREE.TorusGeometry(0.3, 0.05, 8, 26).rotateX(Math.PI / 2), 0.98 * s, 0.05, 0, 0, 0, 0, true);
      b.node('rotor' + i, 'root', 0.98 * s, 0.05, 0);
      b.add('rotor' + i, 'rotor', cyl(0.27, 0.27, 0.006, 20), 0, 0, 0);
      b.add('rotor' + i, 'dark', rbox(0.5, 0.01, 0.05, 0.004), 0, 0.005, 0);
    });
  },
  mender(b) {
    b.add('root', 'body', sph(0.32, 18, 12).scale(1, 0.8, 1), 0, 0, 0, 0, 0, 0, true);
    b.add('root', 'heal', new THREE.TorusGeometry(0.325, 0.028, 6, 26).rotateX(Math.PI / 2), 0, 0, 0);
    b.add('root', 'dark', cyl(0.18, 0.22, 0.12, 12), 0, -0.26, 0);
    b.add('root', 'orange', cyl(0.09, 0.09, 0.06, 10), 0, 0.27, 0);
    b.node('eye', 'root', 0, -0.36, 0);
    b.add('eye', 'heal', sph(0.09, 12, 8), 0, 0, 0);
    b.glow('eye', 'glowGreen', 0.7, 0, 0, 0);
    b.add('root', 'metal', cyl(0.025, 0.025, 0.4, 6).rotateX(Math.PI / 2), 0, -0.1, -0.36);
    b.node('emit', 'root', 0, -0.1, -0.58);
    b.add('emit', 'heal', sph(0.05, 8, 6), 0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * 0.56, z = Math.sin(a) * 0.56;
      b.add('root', 'dark', rbox(0.5, 0.04, 0.06, 0.015), x / 2, 0.1, z / 2, 0, Math.atan2(-z, x), 0);
      b.add('root', 'dark', cyl(0.05, 0.05, 0.1, 8), x, 0.12, z);
      b.node('rotor' + i, 'root', x, 0.18, z);
      b.add('rotor' + i, 'rotor', cyl(0.22, 0.22, 0.005, 18), 0, 0, 0);
      b.add('rotor' + i, 'dark', rbox(0.4, 0.008, 0.04, 0.003), 0, 0.004, 0);
    }
  },
  // the station's snowcat, red like every snowcat in the Alps, with a plough and a gun turret
  groomer(b) {
    const P2 = Math.PI / 2;
    [[-1, 'L'], [1, 'R']].forEach(([s, n]) => {
      b.add('root', 'dark', rbox(0.78, 0.95, 5.0, 0.3), 1.45 * s, 0.55, 0.2, 0, 0, 0, true);
      b.node('tread' + n, 'root', 1.45 * s, 0, 0.2);
      for (let i = 0; i < 17; i++) {
        const z = -2.4 + i * 0.3;
        b.add('tread' + n, 'metal', rbox(0.84, 0.06, 0.1, 0.02), 0, 1.04, z);
        b.add('tread' + n, 'metal', rbox(0.84, 0.06, 0.1, 0.02), 0, 0.05, z);
      }
      [-1.6, 0.2, 2.0].forEach((z, i) => {
        const w = 'wheel' + n + i;
        b.node(w, 'root', 1.86 * s, 0.52, z);
        b.add(w, 'metal', cyl(0.36, 0.36, 0.08, 18).rotateZ(P2), 0, 0, 0);
        b.add(w, 'dark', rbox(0.1, 0.56, 0.1, 0.02), 0.01 * s, 0, 0);
        b.add(w, 'dark', rbox(0.1, 0.1, 0.56, 0.02), 0.01 * s, 0, 0);
      });
    });
    b.add('root', 'body', rbox(2.3, 0.9, 5.0, 0.12), 0, 1.4, 0.1, 0, 0, 0, true);
    b.add('root', 'dark', rbox(2.36, 0.12, 5.06, 0.04), 0, 0.98, 0.1);
    b.add('root', 'body', rbox(2.2, 0.7, 0.5, 0.1), 0, 1.5, -2.25, 0, 0, 0, true);
    // cab
    b.add('root', 'body', rbox(2.1, 1.25, 2.1, 0.14), 0, 2.45, -0.95, 0, 0, 0, true);
    b.add('root', 'glass', rbox(1.86, 0.55, 0.06, 0.03), 0, 2.64, -2.0);
    for (const s of [-1, 1]) b.add('root', 'glass', rbox(0.06, 0.5, 1.5, 0.03), 1.05 * s, 2.64, -0.95);
    b.add('root', 'metal', rbox(2.2, 0.08, 2.2, 0.03), 0, 3.1, -0.95);
    b.add('root', 'dark', rbox(1.6, 0.14, 0.3, 0.04), 0, 3.21, -1.75);
    b.add('root', 'orange', rbox(2.32, 0.1, 5.02, 0.03), 0, 1.78, 0.1);
    for (const [s, n] of [[-1, 'L'], [1, 'R']]) {
      b.node('beacon' + n, 'root', 0.62 * s, 3.36, -1.75);
      b.add('beacon' + n, 'core', cyl(0.1, 0.1, 0.16, 10), 0, 0, 0);
      b.glow('beacon' + n, 'glowAmber', 1.0, 0, 0.04, 0);
    }
    b.node('lights', 'root', 0, 0, 0);
    for (const s of [-1, 1]) {
      b.add('lights', 'lamp', rbox(0.26, 0.14, 0.05, 0.02), 0.6 * s, 3.0, -2.04);
      b.add('lights', 'lamp', rbox(0.32, 0.17, 0.05, 0.02), 0.78 * s, 1.55, -2.52);
      b.glow('lights', 'glowWarm', 1.1, 0.78 * s, 1.55, -2.62);
      b.glow('lights', 'glowWarm', 0.8, 0.6 * s, 3.0, -2.12);
    }
    b.node('eye', 'root', 0, 2.22, -2.06);
    b.add('eye', 'eye', rbox(1.5, 0.07, 0.04, 0.015), 0, 0, 0);
    b.glow('eye', 'glowRed', 1.2, 0, 0, -0.06);
    // engine bay at the back, with the hot core behind a slot: the weak point
    b.add('root', 'body', rbox(2.1, 0.95, 1.9, 0.12), 0, 2.3, 1.45, 0, 0, 0, true);
    b.add('root', 'dark', rbox(1.4, 0.5, 0.06, 0.02), 0, 2.28, 2.41);
    for (let i = 0; i < 4; i++) b.add('root', 'metal', rbox(1.3, 0.04, 0.04, 0.01), 0, 2.1 + i * 0.12, 2.45);
    b.add('root', 'metal', cyl(0.09, 0.09, 1.2, 10), 0.75, 3.25, 1.9);
    b.add('root', 'dark', cyl(0.11, 0.11, 0.1, 10), 0.75, 3.88, 1.9);
    b.add('root', 'dark', rbox(1.5, 0.12, 0.2, 0.03), 0, 1.84, 2.52);
    b.add('root', 'dark', rbox(1.5, 0.12, 0.2, 0.03), 0, 1.26, 2.52);
    for (const s of [-1, 1]) b.add('root', 'dark', rbox(0.14, 0.6, 0.2, 0.03), 0.68 * s, 1.55, 2.52);
    b.node('core', 'root', 0, 1.55, 2.56);
    b.add('core', 'core', rbox(1.18, 0.44, 0.1, 0.03), 0, 0, 0);
    b.glow('core', 'glowAmber', 1.8, 0, 0, 0.16);
    // plough
    b.add('root', 'metal', rbox(4.3, 1.25, 0.22, 0.06), 0, 0.8, -3.25, -0.22, 0, 0, true);
    b.add('root', 'orange', rbox(4.32, 0.12, 0.24, 0.03), 0, 1.4, -3.12, -0.22, 0, 0);
    for (const s of [-1, 1]) {
      b.add('root', 'metal', rbox(0.18, 1.2, 0.75, 0.05), 2.2 * s, 0.8, -2.95, 0, 0.45 * s, 0, true);
      b.add('root', 'dark', cyl(0.08, 0.08, 1.3, 8).rotateX(P2 - 0.35), 0.7 * s, 1.18, -2.6);
    }
    // gun turret on the roof
    b.node('turret', 'root', 0, 3.15, -0.3);
    b.add('turret', 'dark', cyl(0.42, 0.5, 0.22, 16), 0, 0.11, 0, 0, 0, 0, true);
    b.add('turret', 'body', rbox(0.75, 0.42, 0.85, 0.08), 0, 0.43, 0, 0, 0, 0, true);
    for (const s of [-1, 1]) {
      b.add('turret', 'metal', cyl(0.06, 0.07, 0.9, 10).rotateX(P2), 0.17 * s, 0.43, -0.75);
      b.add('turret', 'void', cyl(0.035, 0.035, 0.01, 8).rotateX(P2), 0.17 * s, 0.43, -1.205);
    }
    b.add('turret', 'eye', sph(0.06, 10, 8), 0, 0.56, -0.43);
    b.node('muzzle', 'turret', 0, 0.43, -1.22);
  },
  drone(b) {
    b.add('root', 'body', sph(0.5, 22, 14).scale(1, 0.5, 1.25), 0, 0, 0, 0, 0, 0, true);
    b.add('root', 'glass', new THREE.SphereGeometry(0.3, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1.35), 0, 0.14, 0.02);
    b.add('root', 'dark', rbox(0.46, 0.16, 0.7, 0.06), 0, -0.2, 0.05, 0, 0, 0, true);
    b.add('root', 'orange', rbox(0.62, 0.05, 0.12, 0.02), 0, 0.2, 0.3);
    for (const s of [-1, 1]) b.add('root', 'orange', rbox(0.035, 0.16, 0.3, 0.015), 0.17 * s, 0.22, 0.48, -0.25, 0, 0.2 * s);
    b.add('root', 'metal', cyl(0.035, 0.045, 0.34, 10).rotateX(Math.PI / 2), 0, -0.25, -0.32);
    b.add('root', 'void', cyl(0.022, 0.022, 0.01, 8).rotateX(Math.PI / 2), 0, -0.25, -0.495);
    b.add('root', 'metal', cyl(0.008, 0.008, 0.26, 5), 0.13, 0.33, 0.36);
    b.node('eye', 'root', 0, 0, -0.6);
    b.add('eye', 'dark', new THREE.TorusGeometry(0.125, 0.03, 8, 22), 0, 0, 0.02);
    b.add('eye', 'eye', sph(0.1, 14, 10), 0, 0, 0);
    b.glow('eye', 'glowRed', 0.55, 0, 0, -0.05);
    [[0.66, 0.46], [-0.66, 0.46], [0.66, -0.46], [-0.66, -0.46]].forEach(([x, z], i) => {
      const len = Math.hypot(x, z);
      b.add('root', 'dark', rbox(len * 0.95, 0.05, 0.09, 0.02), x / 2, 0.03, z / 2, 0, Math.atan2(-z, x), 0);
      b.add('root', 'dark', cyl(0.065, 0.065, 0.14, 12), x, 0.06, z);
      b.add('root', 'body', new THREE.TorusGeometry(0.36, 0.028, 6, 30).rotateX(Math.PI / 2), x, 0.11, z);
      b.node('rotor' + i, 'root', x, 0.13, z);
      b.add('rotor' + i, 'rotor', cyl(0.33, 0.33, 0.006, 24), 0, 0, 0);
      b.add('rotor' + i, 'dark', rbox(0.62, 0.008, 0.05, 0.004), 0, 0.006, 0);
    });
  },
  walker(b) {
    b.node('torso', 'root', 0, 1.45, 0);
    b.add('torso', 'body', rbox(0.86, 0.62, 0.56, 0.09), 0, 0, 0, 0, 0, 0, true);
    b.add('torso', 'dark', rbox(0.56, 0.3, 0.08, 0.03), 0, 0.06, -0.29);
    b.add('torso', 'orange', rbox(0.9, 0.12, 0.6, 0.03), 0, -0.22, 0);
    b.add('torso', 'dark', rbox(0.52, 0.42, 0.3, 0.06), 0, 0.05, 0.38, 0, 0, 0, true);
    for (const y of [-0.08, 0.04, 0.16]) b.add('torso', 'metal', rbox(0.4, 0.035, 0.03, 0.01), 0, y, 0.54);
    for (const s of [-1, 1]) b.add('torso', 'body', rbox(0.28, 0.15, 0.42, 0.06), 0.5 * s, 0.27, 0, 0, 0, -0.15 * s, true);
    b.add('torso', 'metal', cyl(0.08, 0.1, 0.14, 10), 0, 0.36, 0);
    b.add('torso', 'dark', rbox(0.16, 0.44, 0.24, 0.05), -0.54, -0.06, 0, 0, 0, 0, true);
    b.add('torso', 'orange', rbox(0.05, 0.5, 0.36, 0.02), -0.64, -0.06, -0.04);
    b.node('head', 'torso', 0, 0.52, -0.04);
    b.add('head', 'body', rbox(0.42, 0.28, 0.4, 0.08), 0, 0, 0, 0, 0, 0, true);
    b.add('head', 'glass', rbox(0.36, 0.11, 0.06, 0.025), 0, 0.02, -0.19);
    b.add('head', 'metal', cyl(0.01, 0.01, 0.3, 5), 0.14, 0.27, 0.1);
    b.node('eye', 'head', 0, 0.02, -0.225);
    b.add('eye', 'eye', rbox(0.28, 0.045, 0.02, 0.008), 0, 0, 0);
    b.glow('eye', 'glowRed', 0.55, 0, 0, -0.04);
    b.node('arm', 'torso', 0.56, 0.02, -0.05);
    b.add('arm', 'dark', rbox(0.2, 0.22, 0.5, 0.05), 0, 0, -0.1, 0, 0, 0, true);
    b.add('arm', 'metal', cyl(0.075, 0.085, 0.3, 12).rotateX(Math.PI / 2), 0, -0.02, -0.4);
    b.add('arm', 'dark', cyl(0.045, 0.05, 0.3, 10).rotateX(Math.PI / 2), 0, -0.02, -0.58);
    b.add('arm', 'orange', cyl(0.065, 0.065, 0.08, 12).rotateX(Math.PI / 2), 0, -0.02, -0.73);
    b.add('arm', 'void', cyl(0.03, 0.03, 0.01, 8).rotateX(Math.PI / 2), 0, -0.02, -0.775);
    b.node('muzzle', 'arm', 0, -0.02, -0.78);
    b.add('root', 'dark', rbox(0.5, 0.18, 0.32, 0.05), 0, 1.12, 0, 0, 0, 0, true);
    for (const [s, n] of [[-1, 'L'], [1, 'R']]) {
      b.node('hip' + n, 'root', 0.24 * s, 1.08, 0);
      b.add('hip' + n, 'metal', cyl(0.1, 0.1, 0.22, 12).rotateZ(Math.PI / 2), 0, 0, 0);
      b.add('hip' + n, 'dark', rbox(0.18, 0.5, 0.22, 0.05), 0, -0.27, 0, 0, 0, 0, true);
      b.node('knee' + n, 'hip' + n, 0, -0.52, 0);
      b.add('knee' + n, 'metal', sph(0.09, 12, 8), 0, 0, 0);
      b.add('knee' + n, 'orange', rbox(0.14, 0.16, 0.07, 0.03), 0, 0.01, -0.1);
      b.add('knee' + n, 'body', rbox(0.16, 0.48, 0.2, 0.05), 0, -0.27, 0, 0, 0, 0, true);
      b.add('knee' + n, 'dark', rbox(0.24, 0.08, 0.38, 0.03), 0, -0.52, -0.06, 0, 0, 0, true);
    }
  },
  tick(b) {
    b.add('root', 'body', sph(0.34, 22, 14).scale(1, 0.62, 1.15), 0, 0.42, 0, 0, 0, 0, true);
    for (const z of [-0.08, 0.1]) b.add('root', 'orange', new THREE.TorusGeometry(0.31, 0.022, 6, 22, Math.PI).scale(1.08, 0.68, 1), 0, 0.42, z);
    b.add('root', 'dark', rbox(0.46, 0.12, 0.62, 0.05), 0, 0.29, 0, 0, 0, 0, true);
    b.add('root', 'dark', sph(0.16, 14, 10).scale(1, 0.85, 1), 0, 0.4, -0.36);
    for (const s of [-1, 1]) {
      b.add('root', 'eye', sph(0.035, 8, 6), 0.075 * s, 0.45, -0.49);
      b.add('root', 'metal', new THREE.ConeGeometry(0.028, 0.15, 6).rotateX(-Math.PI / 2), 0.075 * s, 0.33, -0.52, 0, -0.25 * s, 0);
    }
    // the charge on its back: it glows and flickers before it goes off
    b.add('root', 'metal', new THREE.TorusGeometry(0.15, 0.022, 6, 18).rotateX(Math.PI / 2), 0, 0.6, 0.2);
    b.node('eye', 'root', 0, 0.6, 0.2);
    b.add('eye', 'eye', sph(0.12, 14, 10).scale(1, 0.75, 1), 0, 0, 0);
    b.glow('eye', 'glowRed', 0.75, 0, 0.04, 0);
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1, k = i % 3;
      const n = 'leg' + i;
      b.node(n, 'root', 0.2 * s, 0.38, -0.2 + k * 0.2);
      b.add(n, 'dark', rbox(0.34, 0.045, 0.045, 0.015), 0.15 * s, 0.08, 0, 0, 0, 0.49 * s);
      b.add(n, 'metal', sph(0.034, 8, 6), 0.3 * s, 0.16, 0);
      b.add(n, 'dark', rbox(0.58, 0.04, 0.04, 0.015), 0.38 * s, -0.11, 0, 0, 0, -1.28 * s);
    }
  },
  heavy(b) {
    b.node('body', 'root', 0, 1.55, 0);
    b.add('body', 'body', rbox(2.0, 1.15, 2.3, 0.2), 0, 0, 0, 0, 0, 0, true);
    b.add('body', 'dark', rbox(1.5, 0.18, 1.6, 0.07), 0, 0.62, 0.12, 0, 0, 0, true);
    b.add('body', 'orange', rbox(2.2, 1.0, 0.26, 0.09), 0, -0.05, -1.25, 0.18, 0, 0, true);
    b.add('body', 'dark', rbox(1.2, 0.3, 0.3, 0.07), 0, 0.15, -1.42);
    for (const s of [-1, 1]) {
      b.add('body', 'dark', rbox(0.12, 0.6, 1.9, 0.05), 1.06 * s, -0.22, 0.05, 0, 0, 0, true);
      b.add('body', 'metal', cyl(0.08, 0.1, 0.5, 10), 0.6 * s, 0.82, 0.92);
      b.add('body', 'void', cyl(0.06, 0.06, 0.01, 8), 0.6 * s, 1.075, 0.92);
    }
    b.node('eye', 'body', 0, 0.22, -1.58);
    b.add('eye', 'eye', rbox(0.8, 0.08, 0.05, 0.02), 0, 0, 0);
    b.glow('eye', 'glowRed', 1.1, 0, 0, -0.06);
    b.node('pod', 'body', 0.55, 0.85, -0.2);
    b.add('pod', 'dark', rbox(0.75, 0.55, 0.9, 0.09), 0, 0, 0, 0, 0, 0, true);
    b.add('pod', 'metal', cyl(0.12, 0.12, 0.32, 10), 0, -0.36, 0.1);
    for (const [x, y] of [[-0.17, -0.12], [0.17, -0.12], [-0.17, 0.12], [0.17, 0.12]]) {
      b.add('pod', 'orange', cyl(0.1, 0.1, 0.06, 14).rotateX(Math.PI / 2), x, y, -0.47);
      b.add('pod', 'void', cyl(0.068, 0.068, 0.01, 12).rotateX(Math.PI / 2), x, y, -0.505);
    }
    b.node('muzzle', 'pod', 0, 0, -0.6);
    // weak point: glowing core at the back, inside a cage
    b.add('body', 'metal', new THREE.TorusGeometry(0.4, 0.04, 8, 24), 0, 0.1, 1.2);
    b.add('body', 'metal', rbox(0.06, 0.86, 0.06, 0.02), 0, 0.1, 1.24);
    b.add('body', 'dark', rbox(0.9, 0.12, 0.2, 0.04), 0, 0.52, 1.2);
    b.node('core', 'body', 0, 0.1, 1.17);
    b.add('core', 'core', sph(0.34, 18, 12), 0, 0, 0);
    b.glow('core', 'glowAmber', 1.5, 0, 0, 0.15);
    [[0.95, -0.85], [-0.95, -0.85], [0.95, 0.85], [-0.95, 0.85]].forEach(([x, z], i) => {
      const n = 'leg' + i;
      b.node(n, 'root', x, 1.15, z);
      b.add(n, 'metal', cyl(0.17, 0.17, 0.46, 14).rotateZ(Math.PI / 2), 0, 0, 0);
      b.add(n, 'dark', rbox(0.38, 0.62, 0.44, 0.07), 0, -0.3, 0, 0, 0, 0, true);
      b.add(n, 'metal', cyl(0.07, 0.07, 0.5, 10), 0, -0.68, 0);
      b.add(n, 'body', rbox(0.32, 0.26, 0.38, 0.06), 0, -0.86, 0, 0, 0, 0, true);
      b.add(n, 'dark', rbox(0.58, 0.16, 0.7, 0.06), 0, -1.07, 0, 0, 0, 0, true);
    });
  },
};

const HITS = {
  drone: [{ off: [0, 0, 0], r: 0.6, mult: 1 }, { off: [0, 0, -0.6], r: 0.18, mult: 2, crit: true }],
  walker: [{ off: [0, 1.45, 0], r: 0.56, mult: 1 }, { off: [0, 0.62, 0], r: 0.45, mult: 0.75 }, { off: [0, 1.97, -0.06], r: 0.23, mult: 2, crit: true }],
  tick: [{ off: [0, 0.45, 0], r: 0.5, mult: 1 }],
  heavy: [{ off: [0, 1.55, 0], r: 1.3, mult: 1, armor: true }, { off: [0, 1.65, 1.15], r: 0.42, mult: 2.5, crit: true }],
  sentinel: [{ off: [0, 0, 0], r: 0.56, mult: 1 }, { off: [0, 0.05, -0.6], r: 0.2, mult: 2.5, crit: true }],
  mender: [{ off: [0, 0, 0], r: 0.46, mult: 1 }, { off: [0, -0.36, 0], r: 0.14, mult: 2, crit: true }],
  groomer: [
    { off: [0, 1.5, 0.1], r: 2.05, mult: 1 },
    { off: [0, 2.55, -1.0], r: 1.1, mult: 1 },
    { off: [0, 0.8, -3.25], r: 1.3, mult: 0.2, armor: 'always' },
    { off: [0, 1.55, 2.5], r: 0.62, mult: 2.2, crit: true, engine: true },
    { off: [0, 3.55, -0.3], r: 0.6, mult: 1, part: 'turret' },
  ],
};

const _mx = new THREE.Matrix4(), _qx = new THREE.Quaternion(), _ex = new THREE.Euler(), _vx = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
function buildTemplate(type) {
  const nodes = [{ name: 'root', parent: null, p: [0, 0, 0] }];
  const lists = new Map(), glows = [];
  const b = {
    node(name, parent, x, y, z) { nodes.push({ name, parent, p: [x, y, z] }); },
    add(node, mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = false) {
      let g = geo.index ? geo.toNonIndexed() : geo;
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      g.applyMatrix4(_mx.compose(_vx.set(x, y, z), _qx.setFromEuler(_ex.set(rx, ry, rz)), _one));
      const key = `${node}|${mat}|${shadow ? 1 : 0}`;
      if (!lists.has(key)) lists.set(key, []);
      lists.get(key).push(g);
    },
    glow(node, mat, size, x = 0, y = 0, z = 0) { glows.push({ node, mat, size, p: [x, y, z] }); },
  };
  SPECS[type](b);
  const meshes = [];
  for (const [key, list] of lists) {
    const [node, mat, sh] = key.split('|');
    meshes.push({ node, mat, shadow: sh === '1', geo: list.length > 1 ? mergeGeometries(list) : list[0] });
  }
  return { nodes, meshes, glows };
}

// ---------- beams: the sentinel's laser and the mender's repair ray ----------
class Beams {
  constructor(scene) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.pool = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = 5;
      scene.add(m);
      this.pool.push(m);
    }
    this.n = 0;
  }

  begin() { this.n = 0; }

  draw(from, to, color, width, alpha) {
    const m = this.pool[this.n];
    if (!m) return;
    this.n++;
    const len = from.distanceTo(to);
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(width, width, Math.max(0.01, len));
    m.material.color.copy(color);
    m.material.opacity = alpha;
    m.visible = true;
  }

  end() { for (let i = this.n; i < this.pool.length; i++) this.pool[i].visible = false; }

  dispose() { for (const m of this.pool) { m.parent?.remove(m); m.material.dispose(); } this.pool[0]?.geometry.dispose(); }
}

// ---------- projectiles ----------
class Shots {
  constructor(scene, Q) {
    this.list = [];
    const hdr = Q.bloom ? 3 : 1.3;
    this.boltMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 64);
    this.boltMesh.count = 0;
    this.boltMesh.frustumCulled = false;
    this.hdr = hdr;
    scene.add(this.boltMesh);
    this.rockets = [];
    const rg = new THREE.CylinderGeometry(0.09, 0.12, 0.7, 8).rotateX(Math.PI / 2);
    const rm = Q.low ? new THREE.MeshLambertMaterial({ color: '#3a3d43' }) : new THREE.MeshStandardMaterial({ color: '#3a3d43', metalness: 0.6, roughness: 0.4 });
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb04a').multiplyScalar(hdr) });
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(rg, rm);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), flame);
      f.position.z = 0.4;
      m.add(f);
      m.visible = false;
      scene.add(m);
      this.rockets.push(m);
    }
    this._m = new THREE.Matrix4();
    this._c = new THREE.Color();
  }

  fire(p, v, o) {
    const s = { p: p.clone(), v: v.clone(), prev: p.clone(), life: o.life ?? 4, ...o };
    if (o.kind === 'rocket') {
      s.mesh = this.rockets.find((m) => !m.visible) || null;
      if (s.mesh) s.mesh.visible = true;
    }
    this.list.push(s);
  }

  clear() {
    for (const s of this.list) if (s.mesh) s.mesh.visible = false;
    this.list.length = 0;
  }
}

// ---------- the manager ----------
const GREEN = new THREE.Color('#3dff8a'), RED = new THREE.Color('#ff2a1a');
const WRECK_MAX = 12;

export class Robots {
  constructor(scene, Q, world, hooks) {
    this.scene = scene;
    this.Q = Q;
    this.world = world;
    // { sfx, fx, hurtPlayer(dmg, from), explode(pos, o), onKill(e, how), player, env, rng, hitBarrel,
    //   notify(kind, e), shake(n) }
    this.hooks = hooks;
    this.list = [];
    this.wrecks = [];
    // shared look of every type: built once, reused by each robot that spawns
    this.mats = makeShared(Q, hooks.env);
    // glows shine through fog and snowstorm: you see the eyes before the robot
    for (const m of Object.values(this.mats)) if (m && m.isSpriteMaterial) m.fog = false;
    this.bodies = {};
    this.tpl = {};
    for (const t of Object.keys(TYPES)) { this.bodies[t] = this.mats.body(TYPES[t].color); this.tpl[t] = buildTemplate(t); }
    this.shots = new Shots(scene, Q);
    this.beams = new Beams(scene);
    // flow fields for walkers and drones (and, built when needed, for the snowcat)
    this.ground = new FlowGrid(world.colliders, (c) => c.max[1] > 0.45 && c.min[1] < 1.6, 0.55);
    this.air = new FlowGrid(world.colliders, (c) => c.max[1] > 1.7 && c.min[1] < 3.4, 0.75);
    // the snowcat's grid is built up front: making it when the boss arrives would stutter
    this.big = new FlowGrid(world.colliders, (c) => c.max[1] > 0.45 && c.min[1] < 3.4, 2.15);
    this.gBlock = world.colliders.filter((c) => c.max[1] > 0.45 && c.min[1] < 1.8);
    this.flowT = 0;
    this.bigT = 0;
    this.time = 0;
    this.queue = [];
    this.spawnT = 0;
    this.wave = 0;
    this.boss = null;
    this.threats = [];
    this._t = { x: 0, z: 0 };
    this._v = new THREE.Vector3();
    this._w = new THREE.Vector3();
  }

  get rng() { return this.hooks.rng || Math.random; }

  reset() {
    for (const e of this.list) this.remove(e);
    this.list.length = 0;
    this.clearWrecks();
    this.shots.clear();
    this.queue.length = 0;
    this.wave = 0;
    this.boss = null;
    this.bossCount = 0;
    this.threats.length = 0;
    this.beams.begin(); this.beams.end();
  }

  // A robot's groups and meshes from the shared template. Only the body material is its
  // own (it flashes when hit); everything else is shared.
  instance(type) {
    const t = this.tpl[type], M = this.mats, sh = this.Q.shadows;
    const bodyMat = this.bodies[type].clone();
    const N = {};
    for (const n of t.nodes) {
      const o = new THREE.Group();
      o.position.set(n.p[0], n.p[1], n.p[2]);
      N[n.name] = o;
      if (n.parent) N[n.parent].add(o);
    }
    for (const m of t.meshes) {
      const mesh = new THREE.Mesh(m.geo, m.mat === 'body' ? bodyMat : M[m.mat]);
      mesh.castShadow = sh && m.shadow;
      N[m.node].add(mesh);
    }
    for (const gl of t.glows) {
      const s = new THREE.Sprite(M[gl.mat]);
      s.position.set(gl.p[0], gl.p[1], gl.p[2]);
      s.scale.setScalar(gl.size);
      N[gl.node].add(s);
    }
    const parts = { bodyMat, eye: N.eye, muzzle: N.muzzle || null, hit: HITS[type] };
    if (type === 'drone') parts.rotors = [N.rotor0, N.rotor1, N.rotor2, N.rotor3];
    else if (type === 'walker') { parts.torso = N.torso; parts.legs = [{ hip: N.hipL, knee: N.kneeL, s: -1 }, { hip: N.hipR, knee: N.kneeR, s: 1 }]; }
    else if (type === 'tick') parts.legs = [0, 1, 2, 3, 4, 5].map((i) => ({ leg: N['leg' + i], s: i < 3 ? -1 : 1, k: i % 3 }));
    else if (type === 'heavy') { parts.body = N.body; parts.pod = N.pod; parts.core = N.core; parts.legs = [0, 1, 2, 3].map((i) => ({ leg: N['leg' + i] })); }
    else if (type === 'sentinel') parts.rotors = [N.rotor0, N.rotor1];
    else if (type === 'mender') { parts.rotors = [N.rotor0, N.rotor1, N.rotor2]; parts.emit = N.emit; }
    else if (type === 'groomer') {
      parts.treads = [N.treadL, N.treadR];
      parts.wheels = ['L', 'R'].flatMap((n) => [0, 1, 2].map((i) => N['wheel' + n + i]));
      parts.turret = N.turret; parts.core = N.core; parts.lights = N.lights; parts.beacons = [N.beaconL, N.beaconR];
    }
    return { g: N.root, parts };
  }

  // One of each type in the scene for a moment, so the renderer can compile their shaders
  // before the first wave instead of stuttering when the first robot appears.
  warmup() {
    const list = Object.keys(TYPES).map((t) => this.instance(t));
    for (const { g } of list) { g.position.set(0, -50, 0); this.scene.add(g); }
    const bm = this.beams.pool[0];
    bm.visible = true; bm.position.set(0, -50, 0);
    // the charred look of the wrecks, so the first kill does not compile a shader
    const burnt = new THREE.Mesh(this.tpl.drone.meshes[0].geo, this.mats.burnt);
    burnt.position.set(0, -50, 0);
    this.scene.add(burnt);
    return () => { for (const { g, parts } of list) { this.scene.remove(g); parts.bodyMat.dispose(); } bm.visible = false; this.scene.remove(burnt); };
  }

  // new image-based light (the day has turned): shared materials and each robot's own body
  setEnv(tex) {
    const all = [...Object.values(this.mats), ...Object.values(this.bodies), ...this.list.map((e) => e.parts.bodyMat), ...this.wrecks.map((w) => w.parts.bodyMat)];
    for (const m of all) if (m && m.isMeshStandardMaterial) m.envMap = tex;
  }

  dispose() {
    for (const e of this.list) this.remove(e);
    this.list.length = 0;
    this.clearWrecks();
    this.beams.dispose();
    for (const t of Object.values(this.tpl)) for (const m of t.meshes) m.geo.dispose();
    for (const m of Object.values(this.bodies)) m.dispose();
    for (const m of Object.values(this.mats)) if (m && m.isMaterial) { m.map?.dispose(); m.dispose(); }
  }

  // Composition of wave n. o: { ticks: double ticks from wave 1, heavy: a heavy in every wave }
  startWave(n, o = {}) {
    this.wave = n;
    const rnd = this.rng, q = [];
    const add = (t, k) => { for (let i = 0; i < k; i++) q.push(t); };
    const boss = n % 5 === 0;
    if (boss) {
      add('drone', Math.min(6, 2 + Math.floor(n / 2)));
      add('tick', n >= 10 ? n - 4 : 2);
      if (n >= 10) { add('sentinel', Math.min(3, Math.floor((n - 4) / 3))); add('mender', 1); }
    } else {
      add('drone', Math.min(10, 2 + n));
      if (n >= 2) add('walker', Math.min(8, n - 1 + Math.floor(n / 3)));
      if (n >= 3) add('tick', Math.min(10, (n - 2) * 2));
      if (n >= 4) add('heavy', Math.min(3, Math.floor((n - 2) / 2)));
      if (n >= 4) add('mender', Math.min(3, Math.floor((n - 2) / 2)));
      if (n >= 5) add('sentinel', Math.min(4, Math.floor((n - 3) / 2)));
      if (o.heavy && n >= 2 && !q.includes('heavy')) add('heavy', 1);
    }
    if (o.ticks) { const k = q.filter((t) => t === 'tick').length; add('tick', Math.max(2, k)); }
    // shuffle, heavies and menders late (the menders need something to repair)
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    const late = (t) => (t === 'heavy' ? 2 : t === 'mender' ? 1 : 0);
    q.sort((a, b) => late(a) - late(b));
    if (boss) q.splice(Math.min(2, q.length), 0, 'groomer');
    this.queue = q;
    this.total = q.length;
    this.spawnT = 1.2;
  }

  get remaining() { return this.queue.length + this.list.length; }

  spawn(type, at = null) {
    const P = this.hooks.player.pos, rnd = this.rng;
    // gates far from the player, one of the two farthest at random
    const gates = GATES.map((g) => ({ g, d: Math.hypot(g.x - P.x, g.z - P.z) })).sort((a, b) => b.d - a.d);
    const gate = at ? null : gates[rnd() < 0.6 ? 0 : 1].g;
    const T = TYPES[type], n = this.wave;
    const { g, parts } = this.instance(type);
    const bosses = this.bossCount = (this.bossCount || 0) + (T.boss ? 1 : 0);
    const e = {
      type, T, g, parts,
      pos: at ? at.clone() : new THREE.Vector3(gate.x + (T.boss ? 0 : (rnd() - 0.5) * 3), T.fly ? Math.min(T.alt, 3.2) : 0, gate.z + (T.boss ? 0 : (rnd() - 0.5) * 3)),
      vel: new THREE.Vector3(),
      yaw: gate ? Math.atan2(-gate.dir[0], -gate.dir[1]) : rnd() * Math.PI * 2,
      hp: T.hp * (1 + 0.07 * (n - 1)) * (T.boss ? 1 + 0.25 * (bosses - 1) : 1), max: 0,
      dmgK: 1 + 0.05 * (n - 1), spd: T.speed * (1 + 0.02 * (n - 1)),
      emerge: at ? 0.3 : T.boss ? 2.6 : 1.1, gate: gate || { dir: [Math.sin(rnd() * 6.28), Math.cos(rnd() * 6.28)] },
      fireT: (T.fire || 2) * (0.6 + rnd() * 0.6), teleT: 0, burst: 0, burstT: 0,
      los: false, losT: rnd() * 0.2, strafe: rnd() < 0.5 ? -1 : 1, strafeT: 1 + rnd() * 2,
      flash: 0, phase: rnd() * 10, armT: 0, alive: true, seed: rnd() * 100, stuck: 0, stunT: 0,
    };
    e.max = e.hp;
    if (type === 'groomer') {
      Object.assign(e, { mode: 'drive', ramCd: 5, releaseT: 11, turretHp: T.turretHp * (1 + 0.07 * (n - 1)), track: 0, rev: 0, shoveT: 0, smokeT: 0, aimYaw: 0 });
      e.turretMax = e.turretHp;
      this.boss = e;
      e.engine = this.hooks.sfx.engine(e.pos);
      this.bigT = 0;
    }
    if (type === 'sentinel') Object.assign(e, { hover: null, reposT: 0, chargeT: 0, coolT: 1.5 + rnd() * 1.5, aim: new THREE.Vector3(), noLos: 0 });
    if (type === 'mender') Object.assign(e, { target: null, pickT: 0 });
    g.position.copy(e.pos);
    g.rotation.y = e.yaw;
    this.scene.add(g);
    if (type === 'drone' || type === 'mender' || type === 'sentinel') e.hum = this.hooks.sfx.hum(e.pos);
    this.list.push(e);
    if (gate) this.hooks.fx.flash(_a.set(gate.x, 3, gate.z), '#ff4a3a', 8, 0.5, 16);
    if (T.boss) this.hooks.notify?.('boss', e);
    return e;
  }

  remove(e) {
    e.alive = false;
    e.hum?.stop(); e.hum = null;
    e.engine?.stop(); e.engine = null;
    if (this.boss === e) this.boss = null;
    if (!e.g.parent) return;
    this.scene.remove(e.g);
    e.parts.bodyMat.dispose(); // geometry and the other materials are shared
  }

  // ray against all robots: nearest hit {e, t, mult, crit, armor, part}. `extra` widens the
  // body spheres (not the weak points) for the aim assist; `skip` leaves robots out (rail gun).
  raycast(o, d, tmax, out, extra = 0, skip = null) {
    let best = tmax, hit = null;
    for (const e of this.list) {
      if (!e.alive || (skip && skip.has(e))) continue;
      const T = e.T;
      const cy = e.pos.y + (T.fly ? 0 : T.bound * 0.6);
      if (raySphere(o.x, o.y, o.z, d.x, d.y, d.z, e.pos.x, cy, e.pos.z, T.bound + 0.4 + extra) < 0) continue;
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
      for (const h of e.parts.hit) {
        if (h.part === 'turret' && !(e.turretHp > 0)) continue;
        // local (x, z) rotated by yaw; forward is -z
        const hx = e.pos.x + h.off[0] * c + h.off[2] * s;
        const hz = e.pos.z - h.off[0] * s + h.off[2] * c;
        const hy = e.pos.y + h.off[1];
        const t = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, hx, hy, hz, h.r + (h.crit ? 0 : extra));
        if (t >= 0 && t < best) {
          best = t;
          hit = { e, t, mult: h.mult, crit: !!h.crit, armor: false, part: h.part || null };
          if (h.armor === 'always') hit.armor = true;
          else if (h.armor) {
            // frontal hits bounce off the armour plate
            const fx = -s, fz = -c;
            if (d.x * fx + d.z * fz < -0.35) { hit.mult = 0.35; hit.armor = true; }
          }
          // a stunned snowcat's engine is wide open
          if (h.engine && e.mode === 'stunned') hit.mult = 3.2;
        }
      }
    }
    if (hit) { out.e = hit.e; out.t = hit.t; out.mult = hit.mult; out.crit = hit.crit; out.armor = hit.armor; out.part = hit.part; return out; }
    return null;
  }

  damage(e, n, how, part = null) {
    if (!e.alive) return false;
    if (part === 'turret' && e.turretHp > 0) {
      e.turretHp -= n;
      e.flash = 0.08;
      if (e.turretHp <= 0) this.breakTurret(e);
      n *= 0.25; // the hull feels a little of it
    }
    e.hp -= n;
    e.flash = 0.08;
    if (e.hp <= 0) { this.kill(e, how); return true; }
    return false;
  }

  heal(e, n) {
    if (!e.alive) return;
    e.hp = Math.min(e.max, e.hp + n);
  }

  breakTurret(e) {
    const { fx, sfx } = this.hooks, t = e.parts.turret;
    t.getWorldPosition(_b);
    t.visible = false;
    fx.explosion(_b, 0.7, false);
    fx.debrisBurst(_b, '#262a30', 10, 7, 0.2);
    sfx.explosion(_b, 0.7);
    this.hooks.notify?.('turret', e);
  }

  // EMP: robots in reach are paralysed for a moment
  stunArea(p, r, dur) {
    const { fx, sfx } = this.hooks;
    let n = 0;
    for (const e of this.list) {
      if (!e.alive) continue;
      const cy = e.pos.y + (e.T.fly ? 0 : e.T.bound * 0.5);
      if (Math.hypot(e.pos.x - p.x, cy - p.y, e.pos.z - p.z) - e.T.r > r) continue;
      e.stunT = Math.max(e.stunT, dur * (e.T.boss ? 0.4 : 1));
      e.teleT = 0; e.burst = 0; e.armT = 0;
      if (e.type === 'sentinel') e.chargeT = 0;
      fx.sparks(_a.set(e.pos.x, cy, e.pos.z), 10, '#8fd0ff');
      n++;
    }
    if (n) sfx.stun(p);
    return n;
  }

  kill(e, how) {
    if (!e.alive) return;
    // dead before its own blast goes off: otherwise the explosion damages the same robot
    // again, kills it again, and so on until the call stack overflows
    e.alive = false;
    const { fx, sfx } = this.hooks;
    const c = _a.copy(e.pos);
    if (!e.T.fly) c.y += Math.min(2, e.T.bound * 0.5);
    sfx.death(c);
    const big = e.type === 'heavy' || e.type === 'groomer';
    fx.debrisBurst(c, e.T.color, big ? 22 : e.type === 'walker' ? 12 : 8, big ? 8 : 6, big ? 0.32 : 0.16);
    if (e.type === 'tick' || e.type === 'heavy') {
      this.hooks.explode(c.clone(), { r: e.type === 'heavy' ? 5 : e.T.melee.blast, dmg: e.type === 'heavy' ? 60 : 30, size: e.type === 'heavy' ? 1.3 : 0.6, source: 'robot' });
    } else if (e.type === 'groomer') {
      this.hooks.explode(c.clone(), { r: 6.5, dmg: 70, size: 1.8, source: 'boss' });
    } else {
      fx.explosion(c, e.type === 'walker' ? 0.55 : 0.4, false);
    }
    if (e.type === 'tick') this.remove(e);
    else this.wreck(e, how);
    this.hooks.onKill(e, how);
  }

  // ---------- wrecks ----------
  // The robot's model stays: charred, without its lights, it falls or topples, smokes for a
  // while and then sinks into the snow.
  wreck(e) {
    e.hum?.stop(); e.hum = null;
    e.engine?.stop(); e.engine = null;
    if (this.boss === e) this.boss = null;
    const M = this.mats, P = e.parts, rnd = Math.random;
    const hide = new Set([M.eye, M.core, M.heal, M.lamp, M.glass]);
    e.g.traverse((o) => {
      if (o.isSprite || (o.isMesh && o.material === M.rotor)) o.visible = false;
      else if (o.isMesh) {
        if (hide.has(o.material)) o.material = M.void;
        else if (o.material === M.orange) o.material = M.burnt;
      }
    });
    const bm = P.bodyMat;
    bm.color.multiplyScalar(0.3);
    if (bm.emissive) bm.emissive.setRGB(0, 0, 0);
    if (bm.roughness !== undefined) bm.roughness = 0.9;
    if (e.type === 'groomer' && P.turret.visible) {
      // the turret comes off in the final blast
      P.turret.getWorldPosition(_b);
      P.turret.visible = false;
      this.hooks.fx.debrisBurst(_b, '#262a30', 8, 8, 0.25);
    }
    const fly = !!e.T.fly;
    const w = {
      e, g: e.g, parts: P, type: e.type, t: 0, life: e.type === 'groomer' ? 24 : e.type === 'heavy' ? 15 : 10,
      fly, landed: !fly, vel: e.vel.clone(), spin: new THREE.Vector3((rnd() - 0.5) * 6, (rnd() - 0.5) * 8, (rnd() - 0.5) * 6),
      fall: fly ? 0 : e.type === 'walker' ? 1 : 0, axis: rnd() < 0.5 ? 'x' : 'z', dir: rnd() < 0.5 ? -1 : 1,
      y0: e.g.position.y, smokeT: 0, booms: e.type === 'groomer' ? [0.35, 0.8, 1.3] : [],
      size: e.type === 'groomer' ? 2.2 : e.type === 'heavy' ? 1.4 : e.type === 'walker' ? 0.8 : 0.5,
    };
    if (fly) { w.vel.y = 2 + rnd() * 2; w.vel.x *= 0.6; w.vel.z *= 0.6; }
    this.wrecks.push(w);
    // too many at once: the oldest go first
    if (this.wrecks.length > WRECK_MAX) for (const o of this.wrecks.slice(0, this.wrecks.length - WRECK_MAX)) o.t = Math.max(o.t, o.life);
  }

  clearWrecks() {
    for (const w of this.wrecks) { this.scene.remove(w.g); w.parts.bodyMat.dispose(); }
    this.wrecks.length = 0;
  }

  updateWrecks(dt) {
    const { fx, sfx } = this.hooks;
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i], g = w.g;
      w.t += dt;
      if (!w.landed) {
        // falling out of the sky, tumbling
        w.vel.y -= 18 * dt;
        g.position.addScaledVector(w.vel, dt);
        g.rotation.x += w.spin.x * dt; g.rotation.z += w.spin.z * dt; g.rotation.y += w.spin.y * dt;
        const ground = this.world.groundAt(g.position.x, g.position.z, g.position.y + 0.5);
        if (g.position.y <= ground + 0.3) {
          g.position.y = ground + 0.25;
          w.landed = true;
          g.rotation.x = (Math.random() - 0.5) * 0.9; g.rotation.z = (Math.random() - 0.5) * 0.9;
          fx.explosion(_a.copy(g.position), 0.35, ground < 0.1);
          fx.debrisBurst(_a, '#2a2d33', 5, 4, 0.12);
          sfx.crash(_a, 1);
        }
      } else if (w.type === 'walker' && w.fall < 2) {
        // topples over, faster and faster
        w.fall += dt * 2.2;
        const k = Math.min(1, w.fall * w.fall);
        g.rotation[w.axis] = w.dir * 1.45 * k;
        g.position.y = w.y0 + Math.sin(k * Math.PI) * 0.1;
        if (w.fall >= 1 && !w.thud) { w.thud = true; sfx.crash(g.position, 1.2); fx.dust(g.position, 10, 1.2, 1); w.fall = 2; }
      } else if (w.type === 'heavy' && w.t < 0.7) {
        g.position.y = w.y0 - 0.55 * Math.min(1, w.t / 0.6);
        g.rotation.z = w.dir * 0.12 * Math.min(1, w.t / 0.6);
      } else if (w.type === 'groomer' && w.t < 1) {
        g.rotation.z = w.dir * 0.06 * w.t;
      }
      // the snowcat goes up in a few more blasts
      while (w.booms.length && w.t >= w.booms[0]) {
        w.booms.shift();
        const s = Math.sin(g.rotation.y), c = Math.cos(g.rotation.y), lx = (Math.random() - 0.5) * 2.4, lz = (Math.random() - 0.5) * 4;
        _a.set(g.position.x + lx * c + lz * s, 1.5 + Math.random() * 1.5, g.position.z - lx * s + lz * c);
        fx.explosion(_a, 0.9, false);
        sfx.explosion(_a, 0.9);
        this.hooks.shake?.(0.4);
      }
      // smoke while it burns
      if (w.landed && w.t < w.life - 2) {
        w.smokeT -= dt;
        if (w.smokeT <= 0) {
          w.smokeT = w.size > 1 ? 0.07 : 0.16;
          _a.copy(g.position);
          _a.y += w.size > 1 ? (w.type === 'groomer' ? 2.2 : 1.3) : 0.3;
          if (w.size > 1 || w.t < 3) fx.burn(_a, w.size * 0.8);
          else fx.smoke(_a, w.size);
          if (Math.random() < 0.06) fx.sparks(_a, 4);
        }
      }
      // sink into the snow
      if (w.t > w.life) {
        g.position.y -= dt * (0.5 + w.size * 0.2);
        if (w.t > w.life + 2.5 + w.size) { this.scene.remove(g); w.parts.bodyMat.dispose(); this.wrecks.splice(i, 1); }
      }
    }
  }

  update(dt, player, eyeY) {
    this.time += dt;
    const P = player.pos;
    const eye = _d.set(P.x, P.y + eyeY, P.z);
    // flow fields toward the player, four times a second, each on its own frame
    this.flowT -= dt;
    if (this.flowT <= 0) {
      this.flowT = 0.25;
      this.flowStep = 0;
    }
    if (this.flowStep === 0) { this.ground.build(P.x, P.z); this.flowStep = 1; }
    else if (this.flowStep === 1) { this.air.build(P.x, P.z); this.flowStep = 2; }
    else if (this.flowStep === 2) { if (this.boss && this.big) this.big.build(P.x, P.z); this.flowStep = 3; }
    // spawning
    if (this.queue.length) {
      this.spawnT -= dt;
      const cap = Math.min(16, 7 + this.wave);
      if (this.spawnT <= 0 && this.list.length < cap) {
        this.spawn(this.queue.shift());
        this.spawnT = Math.max(0.45, 1.35 - this.wave * 0.06);
      }
    }
    this.beams.begin();
    this.threats.length = 0;
    for (const e of this.list) if (e.alive) this.think(e, dt, player, eye);
    this.separate(dt);
    for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i].alive) this.list.splice(i, 1);
    this.updateShots(dt, player, eyeY);
    this.updateWrecks(dt);
    this.beams.end();
  }

  // line of sight from the robot's head to the player's eye, refreshed a few times a second
  sight(e, head, eye, dt) {
    e.losT -= dt;
    if (e.losT <= 0) { e.losT = 0.15 + Math.random() * 0.12; e.los = this.world.clear(head.x, head.y, head.z, eye.x, eye.y, eye.z); }
    return e.los;
  }

  think(e, dt, player, eye) {
    const T = e.T, p = e.pos, { sfx } = this.hooks;
    e.phase += dt;
    e.flash = Math.max(0, e.flash - dt);
    // paralysed: no moving, no shooting, flyers sag
    if (e.stunT > 0) {
      e.stunT -= dt;
      e.vel.multiplyScalar(Math.exp(-4 * dt));
      if (T.fly) { p.y = Math.max(1.1, p.y - dt * 1.6); this.pushOut3(e); }
      p.x += e.vel.x * dt; p.z += e.vel.z * dt;
      if (Math.random() < dt * 6) this.hooks.fx.sparks(_a.set(p.x, p.y + (T.fly ? 0 : T.bound * 0.6), p.z), 4, '#8fd0ff');
      if (e.type === 'groomer') e.mode = 'drive';
      this.animate(e, dt, 0);
      if (e.parts.eye) e.parts.eye.scale.setScalar(Math.random() < 0.5 ? 0.2 : 1);
      if (e.hum) e.hum.set(p);
      if (e.engine) e.engine.set(p, 0);
      return;
    }
    if (e.type === 'sentinel') return this.thinkSentinel(e, dt, player, eye);
    if (e.type === 'mender') return this.thinkMender(e, dt, player, eye);
    if (e.type === 'groomer') return this.thinkGroomer(e, dt, player, eye);
    const head = _a.set(p.x, p.y + (T.fly ? 0 : T.bound * 0.85), p.z);
    const dx = eye.x - head.x, dz = eye.z - head.z, dy = eye.y - head.y;
    const dist = Math.hypot(dx, dy, dz), hd = Math.hypot(dx, dz) || 1;
    this.sight(e, head, eye, dt);

    let wx = 0, wz = 0, face = null;
    const grid = T.fly ? this.air : this.ground;
    const flowDir = () => this.flowDir(grid, p, player.pos, dx, dz, hd);

    if (e.emerge > 0) {
      e.emerge -= dt;
      wx = e.gate.dir[0]; wz = e.gate.dir[1];
    } else if (e.side > 0) {
      // stuck on something the flow field does not know (a barrel): step aside for a moment
      e.side -= dt;
      [wx, wz] = flowDir();
      const sx = -wz * e.strafe, sz = wx * e.strafe;
      wx = sx + wx * 0.25; wz = sz + wz * 0.25;
    } else if (e.type === 'tick') {
      [wx, wz] = flowDir();
      face = [dx, dz];
      if (dist < T.melee.range + 0.4 && Math.abs(dy) < 2 && e.armT <= 0) { e.armT = 0.32; sfx.charge(p, 0.3); }
      if (e.armT > 0) {
        e.armT -= dt;
        wx *= 0.3; wz *= 0.3;
        if (e.armT <= 0) { this.kill(e, 'self'); return; }
      }
    } else {
      const [r0, r1] = T.range;
      const want = (r0 + r1) / 2;
      if (e.los && dist < r1) {
        face = [dx, dz];
        e.strafeT -= dt;
        if (e.strafeT <= 0) { e.strafe = -e.strafe; e.strafeT = 1.2 + Math.random() * 1.6; }
        const sx = -dz / hd * e.strafe, sz = dx / hd * e.strafe;
        let fwd = 0;
        if (hd > want + 3) fwd = 0.8; else if (hd < r0) fwd = -0.9;
        wx = sx * 0.75 + (dx / hd) * fwd;
        wz = sz * 0.75 + (dz / hd) * fwd;
        this.gunner(e, dt, eye, player, dist, head);
      } else {
        [wx, wz] = flowDir();
        e.teleT = 0; e.burst = 0;
        e.fireT = Math.max(e.fireT, 0.6);
      }
    }

    // movement
    const spd = e.spd * (e.teleT > 0 && e.type === 'heavy' ? 0.3 : 1);
    this.steer(e, wx, wz, spd, dt);
    if (T.fly) {
      const target = Math.max(2.2, Math.min(6, (player.pos.y > 1 ? player.pos.y + 1.6 : T.alt) + Math.sin(this.time * 1.7 + e.seed) * 0.35));
      e.vel.y += ((target - p.y) * 2.5 - e.vel.y) * Math.min(1, dt * 3);
      p.y += e.vel.y * dt;
      this.pushOut3(e);
    }
    this.face(e, face, dt, e.type === 'heavy' ? 2.2 : 7);
    this.animate(e, dt, dist);
    if (e.hum) e.hum.set(p);
  }

  // direction along the flow field (or straight at the player when the way is free)
  flowDir(grid, p, P, dx, dz, hd) {
    const c = grid.cell(p.x, p.z);
    if (grid.line(p.x, p.z, P.x, P.z) || c < 0 || grid.blocked[c]) return [dx / hd, dz / hd];
    const n = grid.next(c);
    if (n < 0) return [dx / hd, dz / hd];
    const t = grid.center(n, this._t);
    const ux = t.x - p.x, uz = t.z - p.z, l = Math.hypot(ux, uz) || 1;
    return [ux / l, uz / l];
  }

  // shooting with a visible wind-up (walkers, drones, heavies, the snowcat's turret)
  gunner(e, dt, eye, player, dist, head) {
    const T = e.T, { sfx } = this.hooks;
    if (e.teleT > 0) {
      e.teleT -= dt;
      if (e.teleT <= 0) { e.burst = T.burst || 1; e.burstT = 0; }
    } else if (e.burst > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) { this.shoot(e, eye, player, dist); e.burst--; e.burstT = T.gap || 0; if (!e.burst) e.fireT = T.fire * (0.75 + Math.random() * 0.5); }
    } else {
      e.fireT -= dt;
      if (e.fireT <= 0 && dist < T.range[1]) { e.teleT = T.tele; sfx.charge(head, T.tele); }
    }
  }

  // velocity toward (wx, wz) at speed spd, ground push-out and the stuck check
  steer(e, wx, wz, spd, dt) {
    const T = e.T, p = e.pos;
    const k = 1 - Math.exp(-(T.fly ? 3.5 : 7) * dt);
    e.vel.x += (wx * spd - e.vel.x) * k;
    e.vel.z += (wz * spd - e.vel.z) * k;
    const ox = p.x, oz = p.z;
    p.x += e.vel.x * dt;
    p.z += e.vel.z * dt;
    if (!T.fly) this.pushOut2(e);
    // stuck against something while chasing: try the other strafe side
    const moved = Math.hypot(p.x - ox, p.z - oz);
    if (moved < spd * dt * 0.25 && (wx || wz) && e.emerge <= 0) {
      e.stuck += dt;
      if (e.stuck > 0.5) { e.strafe = -e.strafe; e.stuck = 0; e.side = 0.7; }
    } else e.stuck = 0;
    return moved;
  }

  face(e, face, dt, rate) {
    const fdir = face || (Math.hypot(e.vel.x, e.vel.z) > 0.3 ? [e.vel.x, e.vel.z] : null);
    if (!fdir) return;
    const ty = Math.atan2(-fdir[0], -fdir[1]);
    let d = ty - e.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    e.yaw += d * Math.min(1, dt * rate);
  }

  // ---------- sentinel: hovers high, paints you with a laser, then fires ----------
  thinkSentinel(e, dt, player, eye) {
    const T = e.T, L = T.laser, p = e.pos, { sfx } = this.hooks;
    const dx = eye.x - p.x, dz = eye.z - p.z, dy = eye.y - p.y, dist = Math.hypot(dx, dy, dz);
    const los = this.sight(e, p, eye, dt);
    e.noLos = los ? 0 : e.noLos + dt;
    // pick a hover point with a clear view of the player, far out and high up
    e.reposT -= dt;
    if (e.emerge <= 0 && (e.reposT <= 0 || !e.hover || (e.noLos > 1.4 && e.chargeT <= 0))) {
      let best = null;
      for (let k = 0; k < 10; k++) {
        const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 12;
        const x = Math.max(-ARENA + 4, Math.min(ARENA - 4, player.pos.x + Math.cos(a) * r));
        const z = Math.max(-ARENA + 4, Math.min(ARENA - 4, player.pos.z + Math.sin(a) * r));
        const y = 7.6 + Math.random() * 2.2;
        if (!this.world.clear(x, y, z, eye.x, eye.y, eye.z)) continue;
        const d = Math.hypot(x - p.x, z - p.z);
        if (!best || d < best.d) best = { x, y, z, d };
      }
      if (best) e.hover = best;
      e.reposT = 5 + Math.random() * 3;
      e.noLos = 0;
    }
    let wx = 0, wz = 0, ty = T.alt;
    if (e.emerge > 0) { e.emerge -= dt; wx = e.gate.dir[0]; wz = e.gate.dir[1]; ty = 4; }
    else if (e.hover) {
      const hx = e.hover.x - p.x, hz = e.hover.z - p.z, hl = Math.hypot(hx, hz);
      if (hl > 0.6) { wx = hx / hl * Math.min(1, hl / 3); wz = hz / hl * Math.min(1, hl / 3); }
      ty = e.hover.y;
    }
    const charging = e.chargeT > 0;
    this.steer(e, wx, wz, e.spd * (charging ? 0.25 : 1), dt);
    e.vel.y += ((ty + Math.sin(this.time * 1.3 + e.seed) * 0.3 - p.y) * 2 - e.vel.y) * Math.min(1, dt * 2.5);
    p.y += e.vel.y * dt;
    this.pushOut3(e);
    this.face(e, [dx, dz], dt, 5);
    // the laser: it follows you with a lag; the shot goes where the laser points
    const lens = _b;
    e.g.updateMatrixWorld(true);
    e.parts.eye.getWorldPosition(lens);
    if (e.emerge <= 0) {
      e.coolT -= dt;
      if (!charging && e.coolT <= 0 && los && dist < 70) {
        e.chargeT = L.charge;
        e.aim.set(eye.x + (Math.random() - 0.5) * 3, eye.y - 0.3, eye.z + (Math.random() - 0.5) * 3);
        sfx.laser(p, L.charge);
      }
    }
    if (e.chargeT > 0) {
      if (!los && e.noLos > 0.3) { e.chargeT = 0; e.coolT = 1.2; }
      else {
        e.chargeT -= dt;
        const k = 1 - Math.exp(-L.track * dt);
        e.aim.x += (eye.x - e.aim.x) * k; e.aim.y += (eye.y - 0.35 - e.aim.y) * k; e.aim.z += (eye.z - e.aim.z) * k;
        const dir = _c.copy(e.aim).sub(lens).normalize();
        const wh = this.world.raycast(lens.x, lens.y, lens.z, dir.x, dir.y, dir.z, 140, this._lh || (this._lh = {}));
        let tEnd = wh ? wh.t : 140;
        // the beam stops short of your own eyes, or it would fill the screen
        const te = (eye.x - lens.x) * dir.x + (eye.y - lens.y) * dir.y + (eye.z - lens.z) * dir.z;
        if (te > 0 && te < tEnd) {
          const cx = lens.x + dir.x * te - eye.x, cy = lens.y + dir.y * te - eye.y, cz = lens.z + dir.z * te - eye.z;
          if (cx * cx + cy * cy + cz * cz < 4) tEnd = Math.max(0.5, te - 2.2);
        }
        const end = this._v.copy(lens).addScaledVector(dir, tEnd);
        const prog = 1 - e.chargeT / L.charge;
        const blink = prog > 0.8 ? (Math.sin(this.time * 60) > 0 ? 1 : 0.35) : 1;
        this.beams.draw(lens, end, RED, 0.008 + prog * 0.016, (0.35 + prog * 0.6) * blink);
        if (prog > 0.15 && Math.random() < 0.5) this.hooks.fx.trail(end, '#ff3020', 0.18 + prog * 0.2);
        // how close the laser is to the player, for the warning on the screen
        const off = Math.hypot(e.aim.x - eye.x, e.aim.z - eye.z);
        if (los) this.threats.push({ x: p.x, z: p.z, k: prog, on: off < 1.2 });
        if (e.chargeT <= 0) {
          this.shots.fire(lens, dir.multiplyScalar(L.speed), { kind: 'slug', dmg: L.dmg * e.dmgK, r: 0.13, color: '#ff4030', life: 2 });
          sfx.slug(lens);
          this.hooks.fx.flash(lens, '#ff4030', 10, 0.12, 10);
          e.coolT = L.cool * (0.85 + Math.random() * 0.3);
        }
      }
    }
    this.animate(e, dt, dist);
    if (e.hum) e.hum.set(p);
  }

  // ---------- mender: keeps away from you and repairs the others ----------
  thinkMender(e, dt, player, eye) {
    const T = e.T, p = e.pos, P = player.pos;
    const pdx = p.x - P.x, pdz = p.z - P.z, pd = Math.hypot(pdx, pdz) || 1;
    e.pickT -= dt;
    if (e.pickT <= 0 || (e.target && !e.target.alive)) {
      e.pickT = 0.6;
      let best = null, bs = Infinity;
      for (const o of this.list) {
        if (!o.alive || o === e || o.type === 'mender' || o.T.boss || o.emerge > 0) continue;
        const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
        if (d > 34) continue;
        const need = o.hp / o.max;
        const score = need * 30 + d * 0.3 - (o.type === 'heavy' ? 8 : 0) + (need > 0.97 ? 40 : 0);
        if (score < bs) { bs = score; best = o; }
      }
      e.target = best;
    }
    let wx = 0, wz = 0, ty = T.alt;
    const t = e.target;
    if (e.emerge > 0) { e.emerge -= dt; wx = e.gate.dir[0]; wz = e.gate.dir[1]; ty = 3.2; }
    else {
      let gx, gz;
      if (t) {
        // behind its patient, seen from the player
        const tx = t.pos.x - P.x, tz = t.pos.z - P.z, tl = Math.hypot(tx, tz) || 1;
        gx = t.pos.x + (tx / tl) * 5; gz = t.pos.z + (tz / tl) * 5;
        ty = Math.max(T.alt, t.pos.y + (t.T.fly ? 1.6 : t.T.bound + 1.6));
      } else { gx = p.x + (pdx / pd) * 4; gz = p.z + (pdz / pd) * 4; }
      // too close to the player: get away first
      if (pd < 10) { gx = p.x + (pdx / pd) * 6; gz = p.z + (pdz / pd) * 6; }
      gx = Math.max(-ARENA + 3, Math.min(ARENA - 3, gx)); gz = Math.max(-ARENA + 3, Math.min(ARENA - 3, gz));
      const hx = gx - p.x, hz = gz - p.z, hl = Math.hypot(hx, hz);
      if (hl > 0.5) { wx = hx / hl * Math.min(1, hl / 2.5); wz = hz / hl * Math.min(1, hl / 2.5); }
      if (e.stuck > 0.2) ty = 7.4; // fly over whatever is in the way
    }
    this.steer(e, wx, wz, e.spd, dt);
    e.vel.y += ((ty + Math.sin(this.time * 2.1 + e.seed) * 0.25 - p.y) * 2.2 - e.vel.y) * Math.min(1, dt * 3);
    p.y += e.vel.y * dt;
    this.pushOut3(e);
    // repair ray
    if (t && t.alive && e.emerge <= 0) {
      const ty2 = t.pos.y + (t.T.fly ? 0 : t.T.bound * 0.6);
      const d = Math.hypot(t.pos.x - p.x, ty2 - p.y, t.pos.z - p.z);
      this.face(e, [t.pos.x - p.x, t.pos.z - p.z], dt, 6);
      if (d < T.healRange && t.hp < t.max && this.world.clear(p.x, p.y - 0.1, p.z, t.pos.x, ty2, t.pos.z)) {
        this.heal(t, T.heal * e.dmgK * dt);
        e.g.updateMatrixWorld(true);
        e.parts.emit.getWorldPosition(_b);
        _c.set(t.pos.x, ty2, t.pos.z);
        this.beams.draw(_b, _c, GREEN, 0.035 + Math.sin(this.time * 20) * 0.01, 0.75);
        if (Math.random() < dt * 8) this.hooks.fx.sparks(_c, 3, '#3dff8a');
        e.healing = true;
      } else e.healing = false;
    } else { e.healing = false; this.face(e, null, dt, 4); }
    this.animate(e, dt, pd);
    if (e.hum) e.hum.set(p);
  }

  // ---------- the snowcat ----------
  thinkGroomer(e, dt, player, eye) {
    const T = e.T, p = e.pos, P = player.pos, { sfx, fx } = this.hooks;
    const head = _a.set(p.x, p.y + 3.3, p.z);
    const dx = eye.x - head.x, dz = eye.z - head.z, dy = eye.y - head.y;
    const dist = Math.hypot(dx, dy, dz), hd = Math.hypot(P.x - p.x, P.z - p.z) || 1;
    this.sight(e, head, eye, dt);
    const fwdX = -Math.sin(e.yaw), fwdZ = -Math.cos(e.yaw);
    let moved = 0, want = 0;
    e.rev = 0;
    if (e.emerge > 0) {
      e.emerge -= dt;
      moved = this.steer(e, e.gate.dir[0], e.gate.dir[1], e.spd * 0.8, dt);
      want = 0.8;
      this.face(e, null, dt, 1.6);
    } else if (e.mode === 'drive') {
      e.ramCd -= dt;
      e.releaseT -= dt;
      // close in to ramming distance, back off when too close, keep the nose on the player
      let wx = 0, wz = 0, sp = e.spd;
      if (hd > 15 || !e.los) [wx, wz] = this.flowDir(this.big, p, P, (P.x - p.x), (P.z - p.z), hd);
      else if (hd < 9) { wx = -(P.x - p.x) / hd; wz = -(P.z - p.z) / hd; sp *= 0.6; }
      moved = this.steer(e, wx, wz, sp, dt);
      want = wx || wz ? 0.5 : 0.1;
      this.face(e, hd < 16 && e.los ? [P.x - p.x, P.z - p.z] : null, dt, 1.4);
      if (e.turretHp > 0 && e.los) this.gunner(e, dt, eye, player, dist, head);
      else { e.teleT = 0; e.burst = 0; }
      // ram whenever it sees you; cover in the way makes it crash and stall
      if (e.ramCd <= 0 && e.los && hd > 6 && hd < 40) {
        e.mode = 'rev'; e.modeT = 1.2;
        sfx.horn(head);
      }
      // drop ticks out of the back
      if (e.releaseT <= 0) {
        e.releaseT = 13;
        if (this.list.length < 18) for (const s of [-1, 1]) {
          const at = _c.set(p.x - fwdX * 3.4 + fwdZ * s * 1.2, 0, p.z - fwdZ * 3.4 - fwdX * s * 1.2);
          if (!this.world.overlap(at.x - 0.4, 0.1, at.z - 0.4, at.x + 0.4, 0.8, at.z + 0.4)) this.spawn('tick', at);
        }
      }
    } else if (e.mode === 'rev') {
      // stops, turns toward you, lights flashing, engine roaring: the charge is coming
      e.modeT -= dt;
      e.rev = 1;
      e.vel.x *= Math.exp(-6 * dt); e.vel.z *= Math.exp(-6 * dt);
      this.face(e, [P.x - p.x, P.z - p.z], dt, 3.2);
      if (Math.random() < dt * 14) fx.dust(_c.set(p.x - fwdX * 2.6, 0, p.z - fwdZ * 2.6), 2, 1.5, 1.5);
      if (e.modeT <= 0) { e.mode = 'charge'; e.modeT = 2.6; e.dir = [fwdX, fwdZ]; e.rammed = false; e.chargeMoved = 0; }
    } else if (e.mode === 'charge') {
      e.modeT -= dt;
      e.rev = 1;
      const sp = T.ram.speed;
      e.vel.x = e.dir[0] * sp; e.vel.z = e.dir[1] * sp;
      const ox = p.x, oz = p.z;
      p.x += e.vel.x * dt; p.z += e.vel.z * dt;
      const hitBarrel = this.pushOut2(e);
      moved = Math.hypot(p.x - ox, p.z - oz);
      e.chargeMoved += moved;
      if (Math.random() < dt * 20) fx.dust(_c.set(p.x + e.dir[0] * 3.4, 0, p.z + e.dir[1] * 3.4), 3, 3, 2.2);
      if (hitBarrel) this.hooks.shake?.(0.3);
      // run over anything small in the way
      for (const o of this.list) {
        if (o === e || !o.alive || o.T.fly || o.T.boss) continue;
        if (Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < T.r + o.T.r + 0.3) this.damage(o, 900, 'friendly');
      }
      // the player
      const fx0 = p.x + e.dir[0] * 2.2, fz0 = p.z + e.dir[1] * 2.2;
      if (!e.rammed && player.alive && P.y < 3.4 && Math.hypot(P.x - fx0, P.z - fz0) < 2.6) {
        e.rammed = true;
        this.hooks.hurtPlayer(T.ram.dmg * e.dmgK, _c.set(p.x, 1, p.z));
        player.push(e.dir[0] * 13 + (P.x - p.x) / hd * 4, 5.5, e.dir[1] * 13 + (P.z - p.z) / hd * 4);
        this.hooks.shake?.(0.9);
        sfx.crash(_c.set(P.x, 1, P.z), 1.5);
      }
      // into a wall: stuck and dazed, engine open
      if (moved < sp * dt * 0.35 && e.chargeMoved > 1) {
        e.mode = 'stunned'; e.modeT = 2.8;
        e.vel.set(0, 0, 0);
        sfx.crash(_c.set(p.x + e.dir[0] * 3, 1.2, p.z + e.dir[1] * 3), 2);
        sfx.explosion(_c, 0.6);
        fx.dust(_c, 26, 3.5, 2.5);
        fx.sparks(_c, 20);
        this.hooks.shake?.(0.6);
        this.hooks.notify?.('stunned', e);
      } else if (e.modeT <= 0) { e.mode = 'drive'; e.ramCd = 6 + Math.random() * 3; }
    } else if (e.mode === 'stunned') {
      e.modeT -= dt;
      if (Math.random() < dt * 10) { e.g.updateMatrixWorld(true); e.parts.core.getWorldPosition(_c); fx.sparks(_c, 4); fx.smoke(_c, 1.2); }
      if (e.modeT <= 0) { e.mode = 'drive'; e.ramCd = 5 + Math.random() * 3; }
    }
    // shove the player out of the way when they stand against it
    e.shoveT -= dt;
    if (player.alive && P.y < 3.4 && hd < T.r + 0.5 && e.shoveT <= 0 && e.mode !== 'charge') {
      e.shoveT = 0.6;
      player.push((P.x - p.x) / hd * 7, 2, (P.z - p.z) / hd * 7);
      this.hooks.hurtPlayer(8 * e.dmgK, _c.set(p.x, 1, p.z));
    }
    // exhaust
    e.smokeT -= dt;
    if (e.smokeT <= 0) {
      e.smokeT = e.rev ? 0.05 : 0.18;
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
      fx.smoke(_c.set(p.x + 0.75 * c + 1.9 * s, 4, p.z - 0.75 * s + 1.9 * c), e.rev ? 1.3 : 0.7);
    }
    e.track += Math.max(moved, want * dt * (e.rev ? 3 : 0));
    // the turret looks at you
    if (e.turretHp > 0) {
      let d = Math.atan2(-(P.x - p.x), -(P.z - p.z)) - e.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      e.aimYaw += (d - e.aimYaw) * Math.min(1, dt * 3);
      e.parts.turret.rotation.y = e.aimYaw;
    }
    this.animate(e, dt, dist);
    if (e.engine) e.engine.set(p, e.mode === 'rev' ? 0.8 : e.mode === 'charge' ? 1 : moved > 0.01 ? 0.3 : 0.1);
  }

  // circle (radius T.r) against the low boxes; returns whether a barrel was hit (and set off)
  pushOut2(e) {
    const p = e.pos, r = e.T.r;
    let barrel = false;
    for (const c of this.gBlock) {
      if (c.off) continue;
      if (p.x + r <= c.min[0] || p.x - r >= c.max[0] || p.z + r <= c.min[2] || p.z - r >= c.max[2]) continue;
      if (c.barrel && e.T.boss) { this.hooks.hitBarrel(c.barrel, 999, 0.05); barrel = true; continue; }
      // circle vs box: push out along the smaller overlap
      const px = Math.min(p.x + r - c.min[0], c.max[0] - (p.x - r));
      const pz = Math.min(p.z + r - c.min[2], c.max[2] - (p.z - r));
      if (px < pz) p.x += p.x < (c.min[0] + c.max[0]) / 2 ? -px : px;
      else p.z += p.z < (c.min[2] + c.max[2]) / 2 ? -pz : pz;
    }
    return barrel;
  }

  pushOut3(e) {
    const p = e.pos, r = e.T.r;
    for (const c of this.world.colliders) {
      if (c.off) continue;
      if (p.x + r <= c.min[0] || p.x - r >= c.max[0] || p.y + r <= c.min[1] || p.y - r >= c.max[1] || p.z + r <= c.min[2] || p.z - r >= c.max[2]) continue;
      const px = Math.min(p.x + r - c.min[0], c.max[0] - (p.x - r));
      const py = Math.min(p.y + r - c.min[1], c.max[1] - (p.y - r));
      const pz = Math.min(p.z + r - c.min[2], c.max[2] - (p.z - r));
      if (py <= px && py <= pz) { p.y += p.y < (c.min[1] + c.max[1]) / 2 ? -py : py; e.vel.y = 0; }
      else if (px < pz) p.x += p.x < (c.min[0] + c.max[0]) / 2 ? -px : px;
      else p.z += p.z < (c.min[2] + c.max[2]) / 2 ? -pz : pz;
    }
  }

  separate() {
    const L = this.list;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      if (!a.alive || !b.alive || !!a.T.fly !== !!b.T.fly) continue;
      if (a.T.fly && Math.abs(a.pos.y - b.pos.y) > 1.6) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = a.T.r + b.T.r + 0.15;
      if (d >= m || d < 1e-4) continue;
      const ma = a.T.mass || 1, mb = b.T.mass || 1, push = m - d, nx = dx / d, nz = dz / d;
      const ka = mb / (ma + mb), kb = ma / (ma + mb);
      a.pos.x -= nx * push * ka; a.pos.z -= nz * push * ka;
      b.pos.x += nx * push * kb; b.pos.z += nz * push * kb;
    }
  }

  shoot(e, eye, player, dist) {
    const T = e.T, { sfx, fx } = this.hooks;
    const from = _b;
    if (e.parts.muzzle) { e.g.updateMatrixWorld(true); e.parts.muzzle.getWorldPosition(from); }
    else from.set(e.pos.x - Math.sin(e.yaw) * 0.7, e.pos.y - 0.1, e.pos.z - Math.cos(e.yaw) * 0.7);
    const P = T.bolt || T.rocket;
    // aim at the chest, lead a little, miss a little
    const tFly = dist / P.speed;
    const aim = _c.set(eye.x + player.vel.x * tFly * 0.45, eye.y - 0.35 + (T.rocket ? -0.8 : 0), eye.z + player.vel.z * tFly * 0.45);
    const dir = aim.sub(from).normalize();
    const spread = THREE.MathUtils.degToRad(1.2 + dist * 0.045);
    dir.x += (Math.random() - 0.5) * spread * 2; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread * 2;
    dir.normalize();
    if (T.rocket) {
      this.shots.fire(from, dir.multiplyScalar(P.speed), { kind: 'rocket', dmg: P.dmg * e.dmgK, r: P.r, splash: P.splash, life: 6 });
      sfx.enemyShot(from, 'rocket');
      fx.muzzleSmoke(from, dir);
    } else {
      this.shots.fire(from, dir.multiplyScalar(P.speed), { kind: 'bolt', dmg: P.dmg * e.dmgK, r: P.r, color: P.color, life: 3 });
      sfx.enemyShot(from, e.type === 'groomer' ? 'walker' : e.type);
    }
  }

  updateShots(dt, player, eyeY) {
    const S = this.shots, { fx, sfx } = this.hooks, W = this.world;
    const pc0 = { x: player.pos.x, y: player.pos.y + 0.3, z: player.pos.z };
    const pc1 = { x: player.pos.x, y: player.pos.y + eyeY - 0.1, z: player.pos.z };
    const hit = this._hit || (this._hit = {});
    let bi = 0;
    const m = S._m;
    for (let i = S.list.length - 1; i >= 0; i--) {
      const s = S.list[i];
      s.prev.copy(s.p);
      if (s.kind === 'rocket') { s.v.y -= 1.2 * dt; fx.smokeTrail(s.p); }
      s.p.addScaledVector(s.v, dt);
      s.life -= dt;
      const seg = _a.copy(s.p).sub(s.prev), len = seg.length();
      seg.divideScalar(len || 1);
      const wh = W.raycast(s.prev.x, s.prev.y, s.prev.z, seg.x, seg.y, seg.z, len, hit);
      const reach = s.r + (s.kind === 'rocket' ? 0.6 : 0.36);
      const toPlayer = player.alive ? segSegDist(s.prev, s.p, pc0, pc1) : 99;
      let done = false;
      if (toPlayer < reach && (!wh || wh.t > 0)) {
        if (s.kind === 'rocket') this.hooks.explode(s.p.clone(), { r: s.splash, dmg: s.dmg, size: 1, source: 'rocket' });
        else { this.hooks.hurtPlayer(s.dmg, s.prev); fx.fizzle(s.p, s.color); }
        done = true;
      } else if (wh) {
        _b.set(wh.x, wh.y, wh.z);
        if (wh.c.barrel) this.hooks.hitBarrel(wh.c.barrel, s.kind === 'rocket' ? 999 : s.dmg);
        if (s.kind === 'rocket') this.hooks.explode(_b.clone().addScaledVector(seg, -0.3), { r: s.splash, dmg: s.dmg, size: 1, source: 'rocket' });
        else { fx.fizzle(_b, s.color); sfx.impact(_b, 'concrete'); }
        done = true;
      } else if (s.life <= 0) {
        if (s.kind === 'rocket') this.hooks.explode(s.p.clone(), { r: s.splash, dmg: s.dmg, size: 1, source: 'rocket' });
        done = true;
      }
      if (done) {
        if (s.mesh) s.mesh.visible = false;
        S.list.splice(i, 1);
        continue;
      }
      if (s.kind === 'rocket') {
        if (s.mesh) { s.mesh.position.copy(s.p); s.mesh.lookAt(_c.copy(s.p).sub(s.v)); }
      } else if (bi < S.boltMesh.instanceMatrix.count) {
        const r = s.r * 1.4;
        m.makeScale(r, r, r).setPosition(s.p.x, s.p.y, s.p.z);
        S.boltMesh.setMatrixAt(bi, m);
        S.boltMesh.setColorAt(bi, S._c.set(s.color).multiplyScalar(S.hdr));
        bi++;
        if (s.kind === 'slug') { fx.trail(s.p, s.color, 0.3); fx.trail(_c.copy(s.p).addScaledVector(s.v, -0.5 * dt), s.color, 0.26); }
        else if (Math.random() < 0.6) fx.trail(s.p, s.color, s.r * 2.2);
      }
    }
    S.boltMesh.count = bi;
    S.boltMesh.instanceMatrix.needsUpdate = true;
    if (S.boltMesh.instanceColor) S.boltMesh.instanceColor.needsUpdate = true;
  }

  animate(e, dt, dist) {
    const g = e.g, P = e.parts, sp = Math.hypot(e.vel.x, e.vel.z);
    g.position.copy(e.pos);
    g.rotation.y = e.yaw;
    // eye: brighter while winding up a shot
    const tele = e.teleT > 0 ? 1 - e.teleT / e.T.tele : 0;
    if (P.eye) {
      const ch = e.chargeT > 0 ? 1 - e.chargeT / e.T.laser.charge : 0;
      const s = 1 + tele * 0.8 + ch * 0.9 + (e.armT > 0 ? Math.sin(this.time * 60) * 0.4 : 0);
      P.eye.scale.setScalar(s);
    }
    // hit flash
    const fm = P.bodyMat;
    if (fm.emissive) { fm.emissive.setRGB(e.flash > 0 ? 1 : 0, e.flash > 0 ? 0.85 : 0, e.flash > 0 ? 0.7 : 0); }
    if (e.type === 'drone' || e.type === 'sentinel' || e.type === 'mender') {
      for (const r of P.rotors) r.rotation.y += dt * (e.stunT > 0 ? 6 : 40);
      // tilt into the flight direction
      const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
      const fwd = e.vel.x * fx + e.vel.z * fz, side = e.vel.x * -fz + e.vel.z * fx;
      g.rotation.x = -fwd * (e.type === 'sentinel' ? 0.03 : 0.05);
      g.rotation.z = -side * (e.type === 'sentinel' ? 0.04 : 0.06);
      if (e.type === 'mender' && P.eye) P.eye.scale.setScalar(e.healing ? 1.2 + Math.sin(this.time * 18) * 0.25 : 1);
    } else if (e.type === 'walker') {
      e.walk = (e.walk || 0) + sp * dt * 2.6;
      const a = Math.min(1, sp / 2);
      for (const L of P.legs) {
        const ph = e.walk + (L.s > 0 ? Math.PI : 0);
        L.hip.rotation.x = Math.sin(ph) * 0.55 * a;
        L.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.8 * a;
      }
      P.torso.position.y = 1.45 + Math.abs(Math.sin(e.walk)) * 0.06 * a;
      P.torso.rotation.y = Math.sin(e.walk) * 0.05 * a;
    } else if (e.type === 'tick') {
      e.walk = (e.walk || 0) + sp * dt * 5;
      for (const L of P.legs) L.leg.rotation.y = Math.sin(e.walk + L.k * 2.1 + (L.s > 0 ? 1 : 0)) * 0.45;
      g.position.y = e.pos.y + Math.abs(Math.sin(e.walk * 2)) * 0.05;
    } else if (e.type === 'heavy') {
      e.walk = (e.walk || 0) + sp * dt * 1.8;
      P.legs.forEach((L, i) => { L.leg.position.y = 1.15 + Math.max(0, Math.sin(e.walk + (i % 3 ? Math.PI : 0))) * 0.18; });
      P.body.position.y = 1.55 + Math.sin(e.walk * 2) * 0.04;
      P.pod.rotation.x = -tele * 0.3;
      P.core.scale.setScalar(1 + Math.sin(this.time * 6) * 0.08);
    } else if (e.type === 'groomer') {
      const tr = e.track || 0;
      for (const t of P.treads) t.position.z = 0.2 + ((tr % 0.3) - 0.15);
      for (const w of P.wheels) w.rotation.x = -tr / 0.36;
      // body rocks a little with the engine; the beacons pulse; headlights flash before a charge
      g.position.y = e.pos.y + Math.sin(this.time * 30) * (e.rev ? 0.025 : 0.008);
      g.rotation.x = e.mode === 'charge' ? -0.04 : e.mode === 'rev' ? 0.03 : 0;
      const bl = 0.6 + 0.6 * Math.max(0, Math.sin(this.time * 7));
      P.beacons[0].scale.setScalar(bl); P.beacons[1].scale.setScalar(1.2 - bl * 0.5);
      P.lights.visible = e.mode !== 'rev' || Math.sin(this.time * 24) > 0;
      P.core.scale.setScalar(e.mode === 'stunned' ? 1.15 + Math.sin(this.time * 20) * 0.1 : 1 + Math.sin(this.time * 5) * 0.05);
    }
    void dist;
  }
}
