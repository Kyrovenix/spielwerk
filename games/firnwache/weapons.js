// The guns, the grenade and the melee strike: stats, the models in your hands and their
// animation. The rail gun only comes with an upgrade from a supply drop.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const WEAPONS = [
  {
    id: 'pistol', name: 'P9 Pistole', key: 1, dmg: 27, crit: 2, rpm: 400, auto: false, mag: 12, reserve: Infinity, maxReserve: Infinity,
    spreadHip: 1.0, spreadAds: 0.22, bloom: 0.55, bloomMax: 2.6, kick: 1.55, kickYaw: 0.35, reload: 1.25, pellets: 1, range: 140,
    adsZoom: 1.18, adsTime: 0.12, falloff: null, tracerEvery: 0, shake: 0.12,
  },
  {
    id: 'rifle', name: 'SG-12 Sturmgewehr', key: 2, dmg: 20, crit: 2, rpm: 630, auto: true, mag: 30, reserve: 150, maxReserve: 300,
    spreadHip: 1.55, spreadAds: 0.3, bloom: 0.32, bloomMax: 3.4, kick: 0.85, kickYaw: 0.42, reload: 2.05, pellets: 1, range: 160,
    adsZoom: 1.45, adsTime: 0.17, falloff: null, tracerEvery: 2, shake: 0.1,
  },
  {
    id: 'shotgun', name: 'M8 Schrotflinte', key: 3, dmg: 13, crit: 1.5, rpm: 72, auto: false, mag: 6, reserve: 24, maxReserve: 48,
    spreadHip: 5.2, spreadAds: 3.5, bloom: 0, bloomMax: 0, kick: 4.6, kickYaw: 1.1, reloadStart: 0.36, reloadShell: 0.47, pellets: 9, range: 50,
    adsZoom: 1.12, adsTime: 0.15, falloff: [9, 28, 0.3], tracerEvery: 3, shake: 0.32,
  },
  {
    id: 'rail', name: 'RX-4 Schienengewehr', key: 4, dmg: 125, crit: 2, rpm: 50, auto: false, mag: 4, reserve: 8, maxReserve: 20,
    spreadHip: 0.7, spreadAds: 0.04, bloom: 0, bloomMax: 0, kick: 5.4, kickYaw: 0.5, reload: 2.5, pellets: 1, range: 230,
    adsZoom: 2.4, adsTime: 0.22, falloff: null, tracerEvery: 0, shake: 0.45, pierce: true,
  },
];

const mat = (Q, color, o = {}) => (Q.low ? new THREE.MeshLambertMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.5, metalness: o.m ?? 0.4 }));
const rgeo = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r ?? Math.min(w, h, d) * 0.22, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));

function box(g, w, h, d, m, x, y, z, rx = 0, r) {
  const mesh = new THREE.Mesh(rgeo(w, h, d, r), m);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rx;
  g.add(mesh);
  return mesh;
}
function cyl(g, r, len, m, x, y, z, segs = 14, r1 = r) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r1, len, segs).rotateX(Math.PI / 2), m);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}

function flashTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  for (let i = 0; i < 7; i++) {
    g.rotate((Math.PI * 2) / 7 + Math.random() * 0.2);
    const gr = g.createLinearGradient(0, 0, 60, 0);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -6); g.lineTo(58 * (0.6 + Math.random() * 0.4), 0); g.lineTo(0, 6); g.fill();
  }
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, 30);
  rg.addColorStop(0, 'rgba(255,255,230,1)'); rg.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
  return new THREE.CanvasTexture(c);
}

// Models are built along -z (barrel forward), sights on the y axis at x = 0.
// hip: position at the hip; ads: aiming position, still beside the line of sight so the
// crosshair and the target stay free (the camera zooms instead).
function buildModels(Q) {
  const metal = mat(Q, '#454a52', { r: 0.32, m: 0.8 });
  const steel = mat(Q, '#7d848d', { r: 0.25, m: 0.9 });
  const poly = mat(Q, '#25282d', { r: 0.62, m: 0.08 });
  const white = mat(Q, '#d9dde2', { r: 0.42, m: 0.12 });
  const orange = mat(Q, '#e2702a', { r: 0.45, m: 0.1 });
  const glove = mat(Q, '#2b2e33', { r: 0.85, m: 0 });
  const knuckle = mat(Q, '#3a3e45', { r: 0.6, m: 0.1 });
  const sleeve = mat(Q, '#3b4656', { r: 0.9, m: 0 });
  const cuff = mat(Q, '#e2702a', { r: 0.8, m: 0 });
  const voidM = new THREE.MeshBasicMaterial({ color: '#050608' });
  const lens = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3a2a').multiplyScalar(Q.bloom ? 3 : 1.4) });
  const glass = new THREE.MeshBasicMaterial({ color: '#7fb6d8', transparent: true, opacity: 0.22, depthWrite: false });
  const ftex = flashTex();
  const flashMat = new THREE.MeshBasicMaterial({ map: ftex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color('#ffffff').multiplyScalar(Q.bloom ? 2.5 : 1.2) });

  const arm = (g, x, y, z, ry, rx, len) => {
    const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, len, 4, 12).rotateX(Math.PI / 2), sleeve);
    s.position.set(x, y, z);
    s.rotation.set(rx, ry, 0);
    g.add(s);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.03, 12).rotateX(Math.PI / 2), cuff);
    c.position.set(0, 0, -len / 2 - 0.005);
    s.add(c);
  };
  const hands = (g, front, rear) => {
    // right hand around the grip, left hand forward, sleeves going back toward the camera
    box(g, 0.056, 0.078, 0.088, glove, rear[0], rear[1], rear[2], 0, 0.02);
    box(g, 0.02, 0.06, 0.03, knuckle, rear[0] + 0.03, rear[1] + 0.005, rear[2] - 0.02, 0, 0.008);
    arm(g, rear[0] + 0.05, rear[1] - 0.06, rear[2] + 0.21, 0.28, 0.25, 0.26);
    box(g, 0.058, 0.055, 0.095, glove, front[0], front[1], front[2], 0, 0.02);
    box(g, 0.022, 0.03, 0.08, knuckle, front[0] - 0.03, front[1] + 0.01, front[2], 0, 0.008);
    arm(g, front[0] - 0.08, front[1] - 0.07, front[2] + 0.21, -0.45, 0.2, 0.28);
  };
  const flash = (g, z, s) => {
    const f = new THREE.Group();
    for (const r of [0, Math.PI / 2]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), flashMat);
      p.rotation.y = r + Math.PI / 2;
      f.add(p);
    }
    const front = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.7, s * 0.7), flashMat);
    f.add(front);
    f.position.set(0, 0, z);
    f.visible = false;
    g.add(f);
    return f;
  };
  const bore = (g, r, x, y, z) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 12), voidM); m.position.set(x, y, z + 0.0005); m.rotation.y = Math.PI; g.add(m); };

  const M = {};
  { // pistol
    const g = new THREE.Group();
    box(g, 0.03, 0.026, 0.165, poly, 0, -0.014, -0.05, 0, 0.007); // frame
    box(g, 0.0305, 0.006, 0.11, orange, 0, -0.028, -0.07, 0, 0.002);
    box(g, 0.03, 0.112, 0.048, poly, 0, -0.076, 0.016, 0.22, 0.012); // grip
    for (let i = 0; i < 4; i++) box(g, 0.031, 0.006, 0.05, knuckle, 0, -0.05 - i * 0.017, 0.012 + i * 0.0038, 0.22, 0.002);
    box(g, 0.008, 0.005, 0.034, poly, 0, -0.044, -0.024, 0, 0.002); // trigger guard
    box(g, 0.005, 0.016, 0.006, steel, 0, -0.033, -0.013, 0, 0.002);
    const slide = box(g, 0.034, 0.03, 0.19, metal, 0, 0.013, -0.06, 0, 0.007);
    for (let i = 0; i < 5; i++) box(slide, 0.035, 0.022, 0.003, poly, 0, 0, 0.07 - i * 0.008, 0, 0.001);
    box(slide, 0.006, 0.009, 0.01, white, 0, 0.018, -0.085, 0, 0.002);
    box(slide, 0.024, 0.009, 0.01, white, 0, 0.018, 0.085, 0, 0.002);
    box(slide, 0.035, 0.012, 0.03, steel, 0, 0.004, -0.02, 0, 0.003); // ejection port
    bore(slide, 0.0065, 0, 0.002, -0.0952);
    hands(g, [-0.02, -0.07, 0.0], [0.0, -0.08, 0.022]);
    M.pistol = { g, flash: flash(g, -0.17, 0.16), sight: 0.021, hip: [0.17, -0.15, -0.42], ads: [0.125, -0.13, -0.45], adsYaw: 0.05, moving: slide };
  }
  { // rifle
    const g = new THREE.Group();
    box(g, 0.05, 0.062, 0.34, white, 0, 0, -0.02, 0, 0.012); // receiver
    box(g, 0.052, 0.012, 0.1, orange, 0, -0.026, 0.06, 0, 0.004);
    box(g, 0.048, 0.054, 0.22, poly, 0, -0.004, -0.29, 0, 0.014); // handguard
    for (let i = 0; i < 4; i++) box(g, 0.05, 0.012, 0.022, voidM, 0, 0.006, -0.22 - i * 0.04, 0, 0.004);
    cyl(g, 0.0105, 0.18, steel, 0, 0.004, -0.48);
    cyl(g, 0.017, 0.06, metal, 0, 0.004, -0.6, 8); // muzzle brake
    bore(g, 0.008, 0, 0.004, -0.63);
    const magz = box(g, 0.034, 0.13, 0.062, poly, 0, -0.095, -0.06, -0.18, 0.008);
    box(magz, 0.036, 0.016, 0.066, metal, 0, -0.062, 0, 0, 0.004);
    box(g, 0.032, 0.11, 0.046, poly, 0, -0.08, 0.08, 0.3, 0.01); // grip
    box(g, 0.008, 0.005, 0.04, poly, 0, -0.04, 0.03, 0, 0.002);
    box(g, 0.044, 0.068, 0.2, poly, 0, -0.012, 0.25, 0, 0.016); // stock
    box(g, 0.046, 0.074, 0.02, knuckle, 0, -0.012, 0.355, 0, 0.006);
    box(g, 0.026, 0.012, 0.3, metal, 0, 0.037, -0.06, 0, 0.003); // rail
    for (let i = 0; i < 10; i++) box(g, 0.03, 0.005, 0.006, steel, 0, 0.045, -0.19 + i * 0.026, 0, 0.001);
    // reflex sight: an open frame with a tinted pane and the dot
    box(g, 0.036, 0.012, 0.06, metal, 0, 0.049, 0.0, 0, 0.004);
    for (const s of [-1, 1]) box(g, 0.005, 0.036, 0.034, metal, 0.0175 * s, 0.072, -0.008, 0, 0.002);
    box(g, 0.04, 0.005, 0.034, metal, 0, 0.0915, -0.008, 0, 0.002);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), glass);
    pane.position.set(0, 0.072, -0.012);
    g.add(pane);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 4), lens);
    dot.position.set(0, 0.072, -0.011);
    g.add(dot);
    hands(g, [-0.03, -0.045, -0.3], [0.0, -0.07, 0.09]);
    M.rifle = { g, flash: flash(g, -0.66, 0.24), sight: 0.072, hip: [0.19, -0.19, -0.55], ads: [0.145, -0.162, -0.6], adsYaw: 0.045, mag: magz };
  }
  { // shotgun
    const g = new THREE.Group();
    cyl(g, 0.016, 0.62, metal, 0, 0.012, -0.36);
    bore(g, 0.0115, 0, 0.012, -0.67);
    cyl(g, 0.0135, 0.5, poly, 0, -0.022, -0.3);
    box(g, 0.022, 0.006, 0.5, steel, 0, 0.031, -0.33, 0, 0.002); // vent rib
    box(g, 0.05, 0.074, 0.22, metal, 0, -0.004, 0.0, 0, 0.012); // receiver
    box(g, 0.051, 0.02, 0.07, steel, 0, 0.014, -0.02, 0, 0.004);
    const pump = box(g, 0.05, 0.046, 0.15, orange, 0, -0.026, -0.3, 0, 0.012);
    for (let i = 0; i < 5; i++) box(pump, 0.052, 0.006, 0.008, poly, 0, -0.008, -0.05 + i * 0.025, 0, 0.002);
    box(g, 0.034, 0.1, 0.044, poly, 0, -0.072, 0.1, 0.32, 0.01);
    box(g, 0.042, 0.072, 0.22, poly, 0, -0.035, 0.24, 0.12, 0.016);
    box(g, 0.044, 0.078, 0.02, knuckle, 0, -0.05, 0.35, 0.12, 0.006);
    box(g, 0.008, 0.005, 0.036, poly, 0, -0.045, 0.06, 0, 0.002);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 6), white);
    bead.position.set(0, 0.036, -0.65);
    g.add(bead);
    hands(g, [-0.02, -0.06, -0.3], [0.0, -0.08, 0.1]);
    M.shotgun = { g, flash: flash(g, -0.7, 0.32), sight: 0.036, hip: [0.19, -0.18, -0.52], ads: [0.145, -0.158, -0.58], adsYaw: 0.04, pump };
  }
  { // rail gun: two glowing rails between coils, a capacitor pack and a long scope
    const g = new THREE.Group();
    const railGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#62ccff').multiplyScalar(Q.bloom ? 2.6 : 1.3) });
    box(g, 0.056, 0.07, 0.36, poly, 0, -0.008, 0.0, 0, 0.014); // receiver
    box(g, 0.058, 0.014, 0.16, orange, 0, -0.03, 0.05, 0, 0.004);
    for (const sx of [-1, 1]) {
      box(g, 0.012, 0.018, 0.44, metal, 0.017 * sx, 0.006, -0.38, 0, 0.004); // rail carriers
      box(g, 0.004, 0.01, 0.42, railGlow, 0.009 * sx, 0.006, -0.38, 0, 0.001);
    }
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 18), i % 2 ? steel : orange);
      ring.position.set(0, 0.006, -0.22 - i * 0.1);
      g.add(ring);
    }
    box(g, 0.05, 0.016, 0.06, metal, 0, 0.006, -0.62, 0, 0.004); // muzzle cap
    box(g, 0.04, 0.09, 0.12, white, -0.046, -0.02, 0.02, 0, 0.012); // capacitor pack
    box(g, 0.012, 0.03, 0.06, railGlow, -0.068, -0.01, 0.02, 0, 0.003);
    box(g, 0.034, 0.11, 0.046, poly, 0, -0.085, 0.09, 0.3, 0.01); // grip
    box(g, 0.008, 0.005, 0.04, poly, 0, -0.045, 0.04, 0, 0.002);
    const cell = box(g, 0.04, 0.07, 0.07, poly, 0, -0.07, -0.08, -0.1, 0.008); // power cell (the "magazine")
    box(g, 0.046, 0.074, 0.22, poly, 0, -0.016, 0.27, 0, 0.016); // stock
    box(g, 0.048, 0.08, 0.02, knuckle, 0, -0.016, 0.385, 0, 0.006);
    cyl(g, 0.0145, 0.19, metal, 0, 0.06, -0.02, 14); // scope
    cyl(g, 0.019, 0.035, metal, 0, 0.06, -0.125, 14);
    cyl(g, 0.017, 0.03, metal, 0, 0.06, 0.085, 14);
    box(g, 0.02, 0.024, 0.03, metal, 0, 0.042, -0.02, 0, 0.004);
    const lensF = new THREE.Mesh(new THREE.CircleGeometry(0.016, 14), glass);
    lensF.position.set(0, 0.06, -0.144); lensF.rotation.y = Math.PI;
    g.add(lensF);
    hands(g, [-0.03, -0.05, -0.27], [0.0, -0.075, 0.1]);
    M.rail = { g, flash: flash(g, -0.66, 0.22), sight: 0.06, hip: [0.19, -0.2, -0.57], ads: [0.15, -0.17, -0.62], adsYaw: 0.045, mag: cell, magY: -0.07, glow: railGlow, glowBase: railGlow.color.clone() };
  }
  // grenade in the left hand while throwing
  const nade = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10).scale(1, 1.25, 1), mat(Q, '#4b5a3c', { r: 0.6, m: 0.2 }));
  nade.add(body);
  box(nade, 0.02, 0.025, 0.02, metal, 0, 0.045, 0, 0, 0.004);
  box(nade, 0.006, 0.04, 0.012, steel, 0.016, 0.03, 0, 0, 0.002);
  nade.visible = false;
  M.nade = nade;
  return M;
}

const D2R = Math.PI / 180;

export class Arsenal {
  constructor(Q, vmScene) {
    this.Q = Q;
    this.mods = { magMul: 1, reloadMul: 1, spreadMul: 1, nadeMax: 3 };
    this.rateMul = 1;
    this.models = buildModels(Q);
    this.root = new THREE.Group();
    vmScene.add(this.root);
    for (const w of WEAPONS) { const m = this.models[w.id]; m.g.visible = false; this.root.add(m.g); }
    this.root.add(this.models.nade);
    this.reset();
  }

  // owned: which guns are in the loadout; cur: the one in hand
  reset(mods, owned = [true, true, true, false], cur = 1) {
    if (mods) this.mods = mods;
    this.owned = owned.slice();
    this.state = WEAPONS.map((w) => ({ mag: w.mag, reserve: w.reserve }));
    this.cur = cur;
    this.prev = owned[0] && cur !== 0 ? 0 : 2;
    this.cool = 0; this.bloom = 0;
    this.reloading = 0; this.reloadKind = null; this.shellT = 0;
    this.switchT = 0; this.switchTo = -1;
    this.ads = 0; this.adsHeld = false;
    this.kickZ = 0; this.kickRot = 0; this.swayX = 0; this.swayY = 0;
    this.sprintT = 0; this.flashT = 0; this.pumpT = 0;
    this.grenades = 2;
    this.throwT = 0;
    this.meleeT = 0; this.meleeHit = false;
    this.shots = 0; this.hits = 0;
    this.triggerWas = false;
    for (const w of WEAPONS) this.models[w.id].g.visible = false;
    this.models[WEAPONS[this.cur].id].g.visible = true;
  }

  dispose() {
    this.root.parent?.remove(this.root);
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
  }

  get w() { return WEAPONS[this.cur]; }
  get s() { return this.state[this.cur]; }
  // magazine size with the upgrades
  cap(i = this.cur) { return Math.max(1, Math.round(WEAPONS[i].mag * this.mods.magMul)); }

  unlock(i) {
    if (this.owned[i]) return;
    this.owned[i] = true;
    this.state[i].mag = this.cap(i);
  }

  // next owned gun in direction d (1 or -1)
  cycle(d) {
    for (let k = 1; k < WEAPONS.length; k++) {
      const i = (this.cur + d * k + WEAPONS.length * 2) % WEAPONS.length;
      if (this.owned[i]) return i;
    }
    return this.cur;
  }

  select(i) {
    if (i === this.cur && this.switchTo < 0) return false;
    if (i < 0 || i >= WEAPONS.length || !this.owned[i]) return false;
    this.meleeT = 0;
    this.switchTo = i;
    this.switchT = 0.38;
    this.reloading = 0;
    return true;
  }

  canReload() {
    const w = this.w, s = this.s;
    return !this.reloading && this.switchTo < 0 && this.meleeT <= 0 && s.mag < this.cap() && s.reserve > 0;
  }

  startReload() {
    if (!this.canReload()) return false;
    const w = this.w;
    this.reloading = (w.reloadShell ? w.reloadStart : w.reload) * this.mods.reloadMul;
    this.reloadTotal = this.reloading;
    this.reloadKind = w.reloadShell ? 'shells' : 'mag';
    return true;
  }

  // ammo crate: rifle, shotgun and rail ammo, one grenade (k scales the amount)
  addAmmo(k = 1) {
    const add = (i, n) => { const st = this.state[i]; st.reserve = Math.min(WEAPONS[i].maxReserve, st.reserve + Math.max(1, Math.round(n * k))); };
    add(1, 90); add(2, 12);
    if (this.owned[3]) add(3, 4);
    this.grenades = Math.min(this.mods.nadeMax, this.grenades + 1);
  }

  // anything left to fill up?
  wantsAmmo() {
    const full = (i) => this.state[i].reserve >= WEAPONS[i].maxReserve;
    return !(full(1) && full(2) && (!this.owned[3] || full(3)) && this.grenades >= this.mods.nadeMax);
  }

  spread(moveSpeed, grounded, crouched) {
    const w = this.w;
    let s = w.spreadHip + (w.spreadAds - w.spreadHip) * this.ads;
    s += Math.min(1, moveSpeed / 5.4) * (1.1 - this.ads * 0.8);
    if (!grounded) s += 2.2;
    s += this.bloom;
    if (crouched) s *= 0.75;
    return s * this.mods.spreadMul;
  }

  // Advances timers. Returns events: {type:'fire'} | {type:'reloaded'} | {type:'switched'} | {type:'empty'} | {type:'throw'}
  update(dt, inp, sprinting) {
    const ev = [];
    const w = this.w, s = this.s;
    this.cool = Math.max(0, this.cool - dt);
    this.bloom = Math.max(0, this.bloom - dt * (w.auto ? 5 : 6));
    this.flashT = Math.max(0, this.flashT - dt);
    this.sprintT += ((sprinting ? 1 : 0) - this.sprintT) * Math.min(1, dt * 9);
    this.adsHeld = !!inp.ads && !sprinting && this.switchTo < 0 && this.throwT <= 0 && this.meleeT <= 0;
    const adsSpeed = 1 / w.adsTime;
    this.ads = Math.max(0, Math.min(1, this.ads + (this.adsHeld && !this.reloading ? adsSpeed : -adsSpeed * 1.4) * dt));

    // switching weapons: lower, swap, raise
    if (this.switchTo >= 0) {
      this.switchT -= dt;
      if (this.switchT <= 0.19 && this.cur !== this.switchTo) {
        this.models[w.id].g.visible = false;
        this.prev = this.cur;
        this.cur = this.switchTo;
        this.models[this.w.id].g.visible = true;
        this.bloom = 0;
        ev.push({ type: 'switched' });
      }
      if (this.switchT <= 0) this.switchTo = -1;
      return ev;
    }

    // melee strike with the gun: the hit lands a moment after the swing starts
    if (this.meleeT > 0) {
      const before = this.meleeT;
      this.meleeT -= dt;
      if (before > 0.36 && this.meleeT <= 0.36) ev.push({ type: 'melee' });
      if (this.meleeT > 0.12) return ev;
    } else if (inp.melee && this.throwT <= 0) {
      this.meleeT = 0.5;
      this.reloading = 0;
      ev.push({ type: 'swing' });
      return ev;
    }

    // grenade throw
    if (this.throwT > 0) {
      const before = this.throwT;
      this.throwT -= dt;
      if (before > 0.18 && this.throwT <= 0.18) ev.push({ type: 'throw' });
      return ev;
    }
    if (inp.grenade && this.grenades > 0 && !this.reloading) {
      this.grenades--;
      this.throwT = 0.42;
      return ev;
    }

    // reloading
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloadKind === 'shells') {
        if (inp.fire && s.mag > 0) { this.reloading = 0; } // fire cancels the shell reload
        else if (this.reloading <= 0) {
          s.mag++; s.reserve--;
          ev.push({ type: 'shell' });
          if (s.mag < this.cap() && s.reserve > 0) this.reloading = w.reloadShell * this.mods.reloadMul;
          else { this.reloading = 0; ev.push({ type: 'reloaded' }); }
        }
        if (this.reloading > 0) return ev;
      } else {
        if (this.reloading <= 0) {
          const take = Math.min(this.cap() - s.mag, s.reserve);
          s.mag += take;
          if (Number.isFinite(s.reserve)) s.reserve -= take;
          this.reloading = 0;
          ev.push({ type: 'reloaded' });
        }
        return ev;
      }
    }

    // firing
    const pressed = inp.fire && !this.triggerWas;
    this.triggerWas = !!inp.fire;
    // auto-fire holds the trigger: semi-auto guns then fire as fast as they cycle
    const wants = w.auto || inp.autoTrig ? inp.fire : pressed || (inp.fire && this.queued);
    if (pressed && this.cool > 0 && !w.auto) this.queued = true;
    if (wants && this.cool <= 0 && this.sprintT < 0.35) {
      this.queued = false;
      if (s.mag <= 0) {
        if (pressed) ev.push({ type: 'empty' });
        if (s.reserve > 0) this.startReload();
        return ev;
      }
      s.mag--;
      this.cool = 60 / w.rpm / this.rateMul;
      this.bloom = Math.min(w.bloomMax, this.bloom + w.bloom);
      this.kickZ = Math.min(0.09, this.kickZ + (w.id === 'shotgun' ? 0.075 : w.id === 'pistol' ? 0.035 : 0.025));
      this.kickRot = Math.min(0.5, this.kickRot + (w.id === 'shotgun' ? 0.22 : 0.06));
      this.flashT = 0.045;
      if (w.id === 'shotgun') this.pumpT = 0.6;
      if (w.id === 'rail') this.flashT = 0.07;
      ev.push({ type: 'fire' });
      if (s.mag === 0 && s.reserve > 0) ev.push({ type: 'autoReload' });
    }
    return ev;
  }

  // Places the model in front of the view-model camera.
  pose(dt, look, bob, bobAmp, sprint, crouch, time) {
    const w = this.w, m = this.models[w.id];
    this.kickZ += (0 - this.kickZ) * Math.min(1, dt * 14);
    this.kickRot += (0 - this.kickRot) * Math.min(1, dt * 11);
    // sway lags behind the mouse
    this.swayX += (-look.x * 0.0009 - this.swayX) * Math.min(1, dt * 9);
    this.swayY += (look.y * 0.0009 - this.swayY) * Math.min(1, dt * 9);
    const a = this.ads, h = m.hip, d = m.ads;
    let x = h[0] + (d[0] - h[0]) * a, y = h[1] + (d[1] - h[1]) * a, z = h[2] + (d[2] - h[2]) * a;
    const amp = (1 - a * 0.85) * bobAmp;
    x += Math.cos(bob) * 0.012 * amp + this.swayX * (1 - a * 0.7);
    y += -Math.abs(Math.sin(bob)) * 0.014 * amp + this.swayY * (1 - a * 0.7) + Math.sin(time * 1.6) * 0.002 * (1 - a);
    z += this.kickZ;
    let rx = this.kickRot * (1 - a * 0.6), ry = (m.adsYaw || 0) * a, rz = 0;
    // sprinting: gun tilted down and inward
    const sp = this.sprintT;
    x -= 0.05 * sp; y -= 0.05 * sp; rx -= 0.5 * sp; ry += 0.6 * sp; rz += 0.25 * sp;
    rz += crouch * 0.05 * (1 - a);
    // reload: dip and roll
    const magY = m.magY ?? -0.095;
    if (this.reloading > 0) {
      const total = this.reloadKind === 'shells' ? w.reloadShell * this.mods.reloadMul : this.reloadTotal || w.reload;
      const k = this.reloadKind === 'shells' ? 0.6 : Math.sin(Math.min(1, 1 - this.reloading / total) * Math.PI);
      y -= 0.05 * k; rx -= 0.35 * k; rz -= 0.45 * k;
      if (m.mag) m.mag.position.y = magY - 0.12 * Math.max(0, Math.sin(Math.min(1, 1 - this.reloading / total) * Math.PI * 1.2));
    } else if (m.mag) m.mag.position.y = magY;
    // melee: a short shove with the gun, forward and across
    if (this.meleeT > 0) {
      const k = Math.sin(Math.min(1, (0.5 - this.meleeT) / 0.38) * Math.PI);
      x -= 0.1 * k; y += 0.04 * k; z -= 0.16 * k; ry += 0.55 * k; rz += 0.7 * k; rx += 0.15 * k;
    }
    // rail gun: the rails dim after a shot and charge up again
    if (m.glow) {
      const ch = this.cool > 0 ? 1 - this.cool / (60 / w.rpm) : 1;
      m.glow.color.copy(m.glowBase).multiplyScalar(0.15 + 0.85 * ch * ch);
    }
    // switching: drop below the screen
    if (this.switchTo >= 0) {
      const k = this.switchT > 0.19 ? 1 - (this.switchT - 0.19) / 0.19 : this.switchT / 0.19;
      y -= 0.3 * k; rx -= 0.6 * k;
    }
    // grenade throw: gun goes down, hand comes up
    const n = this.models.nade;
    if (this.throwT > 0) {
      const k = Math.sin((1 - this.throwT / 0.42) * Math.PI);
      y -= 0.22 * k; rx -= 0.5 * k;
      n.visible = this.throwT > 0.18;
      n.position.set(-0.12, -0.1 + 0.12 * k, -0.35 - 0.08 * k);
    } else n.visible = false;
    if (m.pump) {
      if (this.pumpT > 0) { this.pumpT -= dt; const k = Math.sin(Math.min(1, (0.6 - this.pumpT) / 0.45) * Math.PI); m.pump.position.z = -0.3 + 0.07 * Math.max(0, k); }
      else m.pump.position.z = -0.3;
    }
    if (m.moving) m.moving.position.z = -0.06 + (this.flashT > 0 ? 0.035 : 0) + (this.s.mag === 0 ? 0.04 : 0);
    m.g.position.set(x, y, z);
    m.g.rotation.set(rx, ry, rz);
    m.flash.visible = this.flashT > 0;
    if (m.flash.visible) { m.flash.rotation.z = Math.random() * Math.PI; const s = 0.8 + Math.random() * 0.5; m.flash.scale.set(s, s, s); }
  }

  // muzzle position of the current gun in view-model camera space
  muzzleLocal() {
    const m = this.models[this.w.id];
    return m.flash.position.clone().applyEuler(m.g.rotation).add(m.g.position);
  }
}
