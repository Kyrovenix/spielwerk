// Station Firn: the arena, its colliders and the mountains around it.
// Everything solid is an axis-aligned box, which keeps collisions and line of sight exact
// and cheap. Visual meshes are merged per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ARENA = 44; // half size of the playable square (m)
export const GATES = [
  { id: 'N', x: 0, z: -ARENA + 2.5, dir: [0, 1] },
  { id: 'S', x: 0, z: ARENA - 2.5, dir: [0, -1] },
  { id: 'O', x: ARENA - 2.5, z: 0, dir: [-1, 0] },
  { id: 'W', x: -ARENA + 2.5, z: 0, dir: [1, 0] },
];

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

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.03 + 3.1, z * 2.03 + 7.7) * 0.27 + vnoise(x * 4.1 + 9.4, z * 4.1 + 1.3) * 0.13 + vnoise(x * 8.3, z * 8.3) * 0.05;
const ridge = (x, z) => { let v = 0, a = 0.6, f = 1; for (let i = 0; i < 4; i++) { v += a * (1 - Math.abs(vnoise(x * f + i * 5.3, z * f - i * 2.1))); a *= 0.5; f *= 2.1; } return v; };

// ---------- textures ----------
function canvasTex(w, h, draw, aniso = 8, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(g, w, h, n, rnd, fill, s0 = 1, s1 = 3) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = typeof fill === 'function' ? fill(rnd) : fill;
    const s = s0 + rnd() * (s1 - s0);
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

function blotches(g, w, h, n, rnd, rgba) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * w * 0.18;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function makeTextures(aniso) {
  const rnd = mulberry(77);
  const T = {};
  T.concrete = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b7babd'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 18, rnd, 'rgba(95,100,108,0.10)');
    speckle(g, w, h, 3200, rnd, (r) => (r() < 0.5 ? 'rgba(70,74,80,0.16)' : 'rgba(255,255,255,0.13)'), 1, 2.4);
    g.fillStyle = 'rgba(55,58,64,0.45)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 2, w, 1); g.fillRect(2, 0, 1, h);
    g.fillStyle = 'rgba(50,52,58,0.35)';
    for (const [x, y] of [[64, 64], [192, 64], [64, 192], [192, 192]]) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  }, aniso);
  T.snow = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#e8eff6'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 60, rnd, 'rgba(160,182,210,0.13)');
    blotches(g, w, h, 30, rnd, 'rgba(255,255,255,0.35)');
    speckle(g, w, h, 5000, rnd, (r) => (r() < 0.6 ? 'rgba(150,170,195,0.12)' : 'rgba(255,255,255,0.5)'), 1, 2);
  }, aniso);
  T.corrugated = canvasTex(256, 256, (g, w, h) => {
    for (let x = 0; x < w; x++) {
      const v = Math.round(205 + 38 * Math.sin((x / 16) * Math.PI * 2));
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, 0, 1, h);
    }
    speckle(g, w, h, 900, rnd, 'rgba(60,50,40,0.12)', 1, 2);
    for (let i = 0; i < 14; i++) { // weather streaks
      const x = rnd() * w, len = 30 + rnd() * 90;
      const gr = g.createLinearGradient(0, h - len, 0, h);
      gr.addColorStop(0, 'rgba(90,70,50,0)'); gr.addColorStop(1, 'rgba(90,70,50,0.22)');
      g.fillStyle = gr; g.fillRect(x, h - len, 2 + rnd() * 3, len);
    }
  }, aniso);
  T.wood = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a77b4d'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      g.fillStyle = `rgba(${90 + rnd() * 30},${60 + rnd() * 20},35,0.25)`; g.fillRect(0, y, w, 64);
      g.fillStyle = 'rgba(40,25,10,0.55)'; g.fillRect(0, y, w, 3);
      for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(70,45,20,0.25)'; g.beginPath(); const yy = y + 8 + rnd() * 50; g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + rnd() * 6 - 3, w * 0.6, yy + rnd() * 6 - 3, w, yy); g.stroke(); }
    }
    g.fillStyle = 'rgba(40,25,10,0.6)'; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h);
  }, aniso);
  T.hazard = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#1d1e21'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#efbe2c';
    for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 64, h); g.lineTo(i * 64 + 32, h); g.lineTo(i * 64 + 32 + h, 0); g.lineTo(i * 64 + h, 0); g.closePath(); g.fill(); }
  }, aniso);
  T.bands = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#d42a1f'; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#f1f0ec'; g.fillRect(0, h / 2, w, h / 2);
    speckle(g, w, h, 300, rnd, 'rgba(60,40,40,0.12)', 1, 2);
  }, aniso);
  T.tracks = canvasTex(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (const x0 of [14, 86]) {
      g.fillStyle = 'rgba(120,130,145,0.32)'; g.fillRect(x0, 0, 28, h);
      g.fillStyle = 'rgba(95,105,120,0.35)';
      for (let y = 0; y < h; y += 12) g.fillRect(x0 + 2, y, 24, 5);
    }
  }, aniso);
  T.tracks.wrapS = THREE.ClampToEdgeWrapping;
  T.panel = canvasTex(128, 128, (g, w, h) => { // server rack front
    g.fillStyle = '#1c2026'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 16) {
      g.fillStyle = '#2a2f37'; g.fillRect(6, y, w - 12, 11);
      for (let x = 12; x < w - 12; x += 10) { g.fillStyle = rnd() < 0.3 ? '#3dff9a' : rnd() < 0.2 ? '#ffb02e' : '#14181d'; g.fillRect(x, y + 4, 4, 3); }
    }
  }, aniso);
  return T;
}

function signTexture(aniso) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f1'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#d42a1f'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff'; g.fillRect(104, 52, 48, 152); g.fillRect(52, 104, 152, 48);
  g.fillStyle = '#1b1d22';
  g.font = '800 84px "Archivo", "Helvetica Neue", Arial, sans-serif';
  g.textBaseline = 'alphabetic';
  g.fillText('STATION FIRN', 292, 128);
  g.font = '600 40px "Archivo", "Helvetica Neue", Arial, sans-serif';
  g.fillStyle = '#4a4f58';
  g.fillText('2970 m ü. M. · Wetter- und Radarstation', 296, 196);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

function flagTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d52b1e'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff'; g.fillRect(52, 24, 24, 80); g.fillRect(24, 52, 80, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// World-scale texture coordinates for a box: textures keep their size on every face.
function worldUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    let u, v;
    if (ny >= nx && ny >= nz) { u = p.getX(i); v = p.getZ(i); }
    else if (nx >= nz) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u * scale, v * scale);
  }
}

// ---------- sky ----------
const SKY_VS = 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FS = `
  uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunVis;
  uniform float stars; uniform vec3 fogCol; uniform float storm;
  varying vec3 vDir;
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(hor, top, pow(smoothstep(-0.02, 0.6, h), 0.7));
    col = mix(col, hor * 0.85, smoothstep(0.0, -0.3, h));
    float s = max(dot(d, sunDir), 0.0);
    col += sunCol * (pow(s, 1400.0) * 6.0 * sunVis + pow(s, 24.0) * 0.28 + pow(s, 4.0) * 0.1);
    if (stars > 0.0 && h > 0.0) {
      // a star in some cells of a fine grid on the sky, brighter ones rarer
      vec3 p = d * 260.0, c = floor(p);
      float r = h3(c);
      if (r > 0.986) {
        vec3 o = vec3(h3(c + 1.7), h3(c + 3.1), h3(c + 5.3)) * 0.6 + 0.2;
        float k = 1.0 - smoothstep(0.0, 0.11 + (r - 0.986) * 6.0, length(fract(p) - o));
        col += vec3(0.85, 0.9, 1.0) * k * stars * smoothstep(0.0, 0.25, h) * (0.5 + (r - 0.986) * 60.0);
      }
    }
    col = mix(col, fogCol, storm);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Time of day across the waves: afternoon, golden hour, sunset, dusk.
const TOD = [
  { k: 0, elev: 34, azim: 28, sun: '#fff3e2', si: 3.1, hs: '#d6e6ff', hg: '#b9c3d0', hi: 1.45, top: '#3a7bd2', hor: '#d3e5f6', fog: '#d6e5f3', win: 0, lamp: 0 },
  { k: 0.45, elev: 14, azim: 52, sun: '#ffd3a4', si: 2.8, hs: '#f0dbcf', hg: '#9a98a6', hi: 1.25, top: '#4870b8', hor: '#ffcfa3', fog: '#e8cbb2', win: 0.35, lamp: 0.3 },
  { k: 0.78, elev: 4, azim: 70, sun: '#ff9d64', si: 2.0, hs: '#cfaccb', hg: '#6d6a80', hi: 1.05, top: '#2d407c', hor: '#ff9166', fog: '#bc9090', win: 1, lamp: 1 },
  { k: 1, elev: 16, azim: 140, sun: '#9db2ff', si: 0.8, hs: '#6a77ad', hg: '#3b3f58', hi: 1.0, top: '#111a3b', hor: '#4d4d7d', fog: '#3e4363', win: 1.5, lamp: 1.6 },
  // night: the moon takes the sun's place, stars come out, the floodlights carry the arena
  { k: 1.3, elev: 32, azim: 200, sun: '#8ea4ff', si: 0.42, hs: '#2f3a63', hg: '#191c2b', hi: 0.5, top: '#03061a', hor: '#141a33', fog: '#10142a', win: 2, lamp: 2.2 },
];
export const NIGHT = 1.3;

export class World {
  constructor(scene, Q) {
    this.scene = scene;
    this.Q = Q;
    this.colliders = [];
    this.anim = [];
    this.barrelDefs = [];
    this.pads = [];
    const aniso = Q.aniso;
    const T = (this.tex = makeTextures(aniso));
    const low = Q.low;
    const M = (p, std = {}) => (low ? new THREE.MeshLambertMaterial(p) : new THREE.MeshStandardMaterial({ ...p, ...std }));
    const tint = (t, c) => { const x = t.clone(); x.needsUpdate = true; return { map: x, color: c }; };
    this.mats = {
      concrete: M({ map: T.concrete }, { roughness: 0.92 }),
      concreteDark: M({ map: T.concrete, color: '#a2a6ac' }, { roughness: 0.9 }),
      tower: M({ map: T.bands }, { roughness: 0.7 }),
      metal: M({ map: T.corrugated, color: '#c9cdd2' }, { roughness: 0.55, metalness: 0.35 }),
      metalLight: M({ color: '#d8dce1' }, { roughness: 0.45, metalness: 0.4 }),
      roof: M({ map: T.corrugated, color: '#5e646d' }, { roughness: 0.6, metalness: 0.3 }),
      contRed: M(tint(T.corrugated, '#b23a2c'), { roughness: 0.6, metalness: 0.25 }),
      contBlue: M(tint(T.corrugated, '#2c5d9e'), { roughness: 0.6, metalness: 0.25 }),
      contOrange: M(tint(T.corrugated, '#e0782e'), { roughness: 0.6, metalness: 0.25 }),
      contWhite: M(tint(T.corrugated, '#e9ebee'), { roughness: 0.6, metalness: 0.2 }),
      contGreen: M(tint(T.corrugated, '#3f6b4b'), { roughness: 0.6, metalness: 0.25 }),
      wood: M({ map: T.wood }, { roughness: 0.85 }),
      hazard: M({ map: T.hazard }, { roughness: 0.7 }),
      rubber: M({ color: '#1d1f23' }, { roughness: 0.95 }),
      rack: M({ map: T.panel, emissive: new THREE.Color('#ffffff'), emissiveMap: T.panel, emissiveIntensity: 0.25 }, { roughness: 0.5 }),
      glass: M({ color: '#1a2533', emissive: new THREE.Color('#ffc677'), emissiveIntensity: 0 }, { roughness: 0.15, metalness: 0.6 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4dc') }),
      redLamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3a2a').multiplyScalar(Q.bloom ? 3 : 1.2) }),
      dark: new THREE.MeshBasicMaterial({ color: '#07090c' }),
      radome: M({ color: '#f2f4f6' }, { roughness: 0.35 }),
      tank: M({ color: '#e9ecef' }, { roughness: 0.4, metalness: 0.5 }),
      snow: M({ map: T.snow }, { roughness: 0.96 }),
    };
    this.mats.snow.map.repeat.set(1, 1);
    this.buckets = new Map();
    this.uvScale = { concrete: 0.25, concreteDark: 0.25, tower: 1 / 3, metal: 0.5, roof: 0.5, contRed: 0.4, contBlue: 0.4, contOrange: 0.4, contWhite: 0.4, contGreen: 0.4, wood: 0.82, hazard: 0.6, rack: 0.6, snow: 0.125 };

    this.buildGround();
    this.buildLayout();
    this.buildTerrain();
    this.flush();
    this.buildSky();
    this.buildLights();
    this.buildSnowfall();
    this.setTime(0, true);
  }

  // ---------- builders ----------
  geo(key, g) {
    let list = this.buckets.get(key);
    if (!list) this.buckets.set(key, (list = []));
    list.push(g);
  }

  // Solid box from corner to corner; `key` picks the material, null makes it invisible.
  box(x0, y0, z0, x1, y1, z1, key, o = {}) {
    if (key) {
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      worldUV(g, this.uvScale[key] ?? 0.5);
      this.geo(key, g);
    }
    if (o.collide !== false) {
      const c = { min: [x0, y0, z0], max: [x1, y1, z1], mat: o.surf || key || 'concrete' };
      this.colliders.push(c);
      return c;
    }
    return null;
  }

  flush() {
    for (const [key, list] of this.buckets) {
      const geo = mergeGeometries(list);
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(geo, this.mats[key]);
      mesh.castShadow = this.Q.shadows && key !== 'snow' && key !== 'lamp' && key !== 'redLamp' && key !== 'dark';
      mesh.receiveShadow = this.Q.shadows;
      this.scene.add(mesh);
    }
    this.buckets.clear();
  }

  buildGround() {
    const A = ARENA;
    // the floor and the walls around the arena (invisible, the terrain shows the cliffs)
    this.box(-90, -2, -90, 90, 0, 90, null, { surf: 'snow' });
    this.box(-90, -2, -90, -A, 60, 90, null, { surf: 'rock' });
    this.box(A, -2, -90, 90, 60, 90, null, { surf: 'rock' });
    this.box(-90, -2, -90, 90, 60, -A, null, { surf: 'rock' });
    this.box(-90, -2, A, 90, 60, 90, null, { surf: 'rock' });
    const plane = new THREE.PlaneGeometry(A * 2 + 6, A * 2 + 6, 1, 1);
    plane.rotateX(-Math.PI / 2);
    const uv = plane.attributes.uv, p = plane.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 8, p.getZ(i) / 8);
    const floor = new THREE.Mesh(plane, this.mats.snow);
    floor.receiveShadow = this.Q.shadows;
    this.scene.add(floor);
    // plowed tracks of the snowcat between the gates
    const tm = new THREE.MeshLambertMaterial({ map: this.tex.tracks, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    for (const [rot, len] of [[0, A * 2], [Math.PI / 2, A * 2]]) {
      const g = new THREE.PlaneGeometry(4.2, len, 1, 1);
      g.rotateX(-Math.PI / 2);
      g.rotateY(rot);
      const u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) * len / 8);
      const m = new THREE.Mesh(g, tm);
      m.position.y = 0.012;
      m.receiveShadow = this.Q.shadows;
      this.scene.add(m);
    }
  }

  buildLayout() {
    const b = (...a) => this.box(...a);

    // --- radar tower (centre) ---
    b(-3, 0, -3, 3, 9, 3, 'tower');
    b(-3.6, 9, -3.6, 3.6, 9.4, 3.6, 'concreteDark');
    b(-1.2, 0, 3, 1.2, 2.4, 3.05, 'rubber', { collide: false }); // door
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.7, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), this.mats.radome);
    dome.position.set(0, 9.4, 0);
    dome.castShadow = this.Q.shadows;
    this.scene.add(dome);
    const mast = new THREE.Group();
    mast.position.set(2.6, 9.4, 2.6);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8).translate(0, 1.6, 0), this.mats.metalLight);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.08), this.mats.metalLight);
    bar.position.y = 3.2;
    const spin = new THREE.Group();
    spin.position.y = 3.2;
    pole.castShadow = bar.castShadow = this.Q.shadows;
    bar.position.y = 0;
    spin.add(bar);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), this.mats.redLamp);
    beacon.position.y = 3.45;
    mast.add(pole, spin, beacon);
    this.scene.add(mast);
    this.anim.push((dt) => { spin.rotation.y += dt * 1.6; });

    // --- laboratory (north-west), with doors and windows ---
    const H = 4.2, sill = 1.1, lint = 2.3, door = 3.0;
    const wallX = (x0, x1, z0, z1, gaps, key = 'concrete') => { // wall along x with gaps [x0,x1,type]
      let x = x0;
      for (const [g0, g1, type] of gaps) {
        if (g0 > x) b(x, 0, z0, g0, H, z1, key);
        if (type === 'win') { b(g0, 0, z0, g1, sill, z1, key); b(g0, lint, z0, g1, H, z1, key); }
        else b(g0, door, z0, g1, H, z1, key);
        x = g1;
      }
      if (x < x1) b(x, 0, z0, x1, H, z1, key);
    };
    const wallZ = (z0, z1, x0, x1, gaps, key = 'concrete') => {
      let z = z0;
      for (const [g0, g1, type] of gaps) {
        if (g0 > z) b(x0, 0, z, x1, H, g0, key);
        if (type === 'win') { b(x0, 0, g0, x1, sill, g1, key); b(x0, lint, g0, x1, H, g1, key); }
        else b(x0, door, g0, x1, H, g1, key);
        z = g1;
      }
      if (z < z1) b(x0, 0, z, x1, H, z1, key);
    };
    wallX(-32, -16, -26, -25.6, [[-29.6, -27.6, 'win'], [-22.4, -20.4, 'win']]);
    wallX(-32, -16, -14.4, -14, [[-25.2, -22.8, 'door'], [-20, -18, 'win']]);
    wallZ(-25.6, -14.4, -32, -31.6, [[-22, -20, 'win']]);
    wallZ(-25.6, -14.4, -16.4, -16, [[-21.2, -18.8, 'door']]);
    b(-32.3, H, -26.3, -15.7, H + 0.4, -13.7, 'roof');
    b(-31.6, 0, -25.6, -16.4, 0.02, -14.4, 'concreteDark', { collide: false });
    b(-29.5, 0, -23.5, -26.5, 0.95, -22.6, 'metalLight', { surf: 'metal' });
    b(-22.5, 0, -18.4, -19.5, 0.95, -17.5, 'metalLight', { surf: 'metal' });
    b(-31.5, 0, -18.6, -30.7, 2.15, -15.0, 'rack', { surf: 'metal' });
    b(-18.4, 0, -25.4, -17.2, 1.2, -24.2, 'wood');
    b(-25, H - 0.06, -21, -22, H - 0.01, -19.5, 'lamp', { collide: false });
    // window panes glow from inside at dusk
    for (const [x0, x1] of [[-29.6, -27.6], [-22.4, -20.4]]) b(x0, sill, -25.85, x1, lint, -25.75, 'glass', { collide: false });
    b(-20, sill, -14.25, -18, lint, -14.15, 'glass', { collide: false });
    b(-31.85, sill, -22, -31.75, lint, -20, 'glass', { collide: false });
    // weather mast with a cup anemometer on the roof
    const wm = new THREE.Group();
    wm.position.set(-18.5, H + 0.4, -24.5);
    wm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6).translate(0, 1.3, 0), this.mats.metalLight));
    const cups = new THREE.Group();
    cups.position.y = 2.65;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.025).translate(0.25, 0, 0), this.mats.metalLight);
      arm.rotation.y = a;
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6, 0, Math.PI), this.mats.metalLight);
      cup.position.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
      cup.rotation.y = a;
      cups.add(arm, cup);
    }
    wm.add(cups);
    this.scene.add(wm);
    this.anim.push((dt) => { cups.rotation.y += dt * 5.5; });
    // the sign beside the door
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.25), new THREE.MeshLambertMaterial({ map: signTexture(this.Q.aniso) }));
    sign.position.set(-28.6, 3.0, -13.97);
    this.scene.add(sign);
    // swiss flag on a pole
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 7, 8).translate(0, 3.5, 0), this.mats.metalLight);
    fp.position.set(-13.6, 0, -12.6);
    fp.castShadow = this.Q.shadows;
    this.scene.add(fp);
    this.box(-13.75, 0, -12.75, -13.45, 7, -12.45, null, { surf: 'metal' });
    const fg = new THREE.PlaneGeometry(1.5, 1.5, 12, 8).translate(0.75, 0, 0);
    const flag = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
    flag.position.set(-13.6, 6.2, -12.6);
    flag.castShadow = this.Q.shadows;
    this.scene.add(flag);
    const base = Float32Array.from(fg.attributes.position.array);
    let ft = 0;
    this.anim.push((dt) => {
      ft += dt;
      const p = fg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        p.setZ(i, Math.sin(x * 3.2 - ft * 5.2 + y * 0.8) * 0.12 * x);
        p.setY(i, y - x * 0.06);
      }
      p.needsUpdate = true;
      fg.computeVertexNormals();
    });

    // --- hangar (north-east) ---
    b(14, 0, -30.5, 32, 6, -30, 'metal');
    for (const x of [14, 23, 32]) b(x - 0.25, 0, -16.25, x + 0.25, 6, -15.75, 'concreteDark');
    b(13.75, 0, -30, 14.25, 6, -24, 'metal');
    b(31.75, 0, -30, 32.25, 6, -22, 'metal');
    b(13.5, 6, -30.6, 32.5, 6.4, -15.4, 'roof');
    b(18.8, 0.5, -25.2, 21.2, 1.9, -21.0, 'contOrange', { surf: 'metal' }); // snowcat body
    b(19.0, 1.9, -22.6, 21.0, 3.0, -21.2, 'contOrange', { surf: 'metal' });
    b(18.5, 0, -25.6, 19.1, 0.95, -20.6, 'rubber');
    b(20.9, 0, -25.6, 21.5, 0.95, -20.6, 'rubber');
    b(19.05, 2.05, -21.18, 20.95, 2.85, -21.12, 'glass', { collide: false });
    b(27, 0, -28.6, 28.2, 1.2, -27.4, 'wood');
    b(28.4, 0, -28.6, 29.6, 1.2, -27.4, 'wood');
    b(27.6, 1.2, -28.5, 28.8, 2.4, -27.3, 'wood');
    b(15.2, 5.85, -24, 17.8, 5.95, -23, 'lamp', { collide: false });
    b(26.2, 5.85, -24, 28.8, 5.95, -23, 'lamp', { collide: false });

    // --- container yard (south-west) with stairs onto a roof ---
    const L = 6.06, CH = 2.59, W = 2.44;
    b(-32, 0, 16, -32 + L, CH, 16 + W, 'contRed', { surf: 'metal' });
    b(-32, 0, 16 + W, -32 + L, CH, 16 + 2 * W, 'contBlue', { surf: 'metal' });
    b(-32, CH, 16, -32 + L, 2 * CH, 16 + W, 'contOrange', { surf: 'metal' });
    for (let k = 1; k <= 6; k++) {
      const x0 = -32 + L + (6 - k) * 0.5;
      b(x0, 0, 18.6, x0 + 0.5, k * 0.43, 19.9, 'hazard', { surf: 'metal' });
    }
    b(-21.5, 0, 20, -21.5 + W, CH, 20 + L, 'contWhite', { surf: 'metal' });
    b(-31, 0, 27, -31 + L, CH, 27 + W, 'contGreen', { surf: 'metal' });
    b(-31, 0, 27 + W, -31 + L, CH, 27 + 2 * W, 'contRed', { surf: 'metal' });
    b(-31, CH, 27, -31 + L, 2 * CH, 27 + W, 'contBlue', { surf: 'metal' });

    // --- fuel depot (south-east) ---
    for (const x of [20.5, 25.5]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 5.2, 24).translate(0, 2.6 + 0.3, 0), this.mats.tank);
      tank.position.set(x, 0, 20);
      tank.castShadow = tank.receiveShadow = this.Q.shadows;
      this.scene.add(tank);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.18).translate(0, 5.5 - 1.62, 0), this.mats.tank);
      cap.position.set(x, 0, 20);
      this.scene.add(cap);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.72, 0.5, 24).translate(0, 4.2, 0), this.mats.hazard);
      band.position.set(x, 0, 20);
      this.scene.add(band);
      this.box(x - 1.45, 0, 18.55, x + 1.45, 5.6, 21.45, null, { surf: 'metal' });
    }
    b(17.6, 0, 17.4, 28.4, 0.3, 22.6, 'concreteDark');
    b(15.5, 0, 24.5, 18.5, 1.1, 25.1, 'concreteDark');
    b(19.6, 0, 24.5, 22.6, 1.1, 25.1, 'concreteDark');
    b(23.7, 0, 24.5, 26.7, 1.1, 25.1, 'concreteDark');
    b(15.5, 0, 16.6, 16.1, 1.1, 19.6, 'concreteDark');
    b(15.5, 0, 20.9, 16.1, 1.1, 23.9, 'concreteDark');

    // --- cover around the tower ---
    for (const s of [-1, 1]) {
      b(-7, 0, s * 13 - 0.3, -4, 1.1, s * 13 + 0.3, 'concreteDark');
      b(4, 0, s * 13 - 0.3, 7, 1.1, s * 13 + 0.3, 'concreteDark');
      b(s * 13 - 0.3, 0, -7, s * 13 + 0.3, 1.1, -4, 'concreteDark');
      b(s * 13 - 0.3, 0, 4, s * 13 + 0.3, 1.1, 7, 'concreteDark');
    }
    // crates in the open
    const crate = (x, z, y = 0, s = 1.2) => b(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, 'wood');
    crate(8, -24); crate(9.3, -24); crate(8.6, -24, 1.2);
    crate(-8, 26); crate(-6.7, 26.2);
    crate(32, 6); crate(32, 7.3); crate(32.1, 6.6, 1.2);
    crate(-34, -4); crate(-35.3, -4.2);
    crate(36, -36); crate(-36, 36); crate(36, 34); crate(-37, -36.5);
    b(30, 0, -6.3, 33, 1.1, -5.7, 'concreteDark');
    b(-33, 0, 5.7, -30, 1.1, 6.3, 'concreteDark');
    b(-3, 0, 30, 3, 1.1, 30.6, 'concreteDark');
    b(-3, 0, -30.6, 3, 1.1, -30, 'concreteDark');

    // --- floodlight poles (they light up at dusk) ---
    this.lampHeads = [];
    for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
      b(x - 0.15, 0, z - 0.15, x + 0.15, 8, z + 0.15, 'metalLight', { surf: 'metal' });
      b(x - 0.7, 8, z - 0.25, x + 0.7, 8.5, z + 0.25, 'roof', { collide: false });
      b(x - 0.6, 7.98, z - 0.18, x + 0.6, 8.02, z + 0.18, 'lamp', { collide: false });
    }

    // --- gates in the rock: enemies come out of these ---
    for (const g of GATES) {
      const [dx, dz] = g.dir;
      const ax = Math.abs(dx) > 0; // gate faces along x
      const cx = g.x - dx * 2.5, cz = g.z - dz * 2.5; // on the arena border
      const frame = (a0, a1, y0, y1, key) => {
        let x0, x1, z0, z1;
        if (ax) { const e0 = cx - dx * 0.5, e1 = cx - dx * 2.8; x0 = Math.min(e0, e1); x1 = Math.max(e0, e1); z0 = cz + a0; z1 = cz + a1; }
        else { const e0 = cz - dz * 0.5, e1 = cz - dz * 2.8; z0 = Math.min(e0, e1); z1 = Math.max(e0, e1); x0 = cx + a0; x1 = cx + a1; }
        this.box(x0, y0, z0, x1, y1, z1, key, { collide: false });
      };
      frame(-4.2, -3.2, 0, 5.6, 'concreteDark');
      frame(3.2, 4.2, 0, 5.6, 'concreteDark');
      frame(-4.2, 4.2, 5.0, 6.2, 'concreteDark');
      frame(-4.2, 4.2, 4.6, 5.0, 'hazard');
      frame(-3.2, 3.2, 0, 4.6, 'dark'); // tunnel darkness behind the frame
      frame(-0.5, 0.5, 5.9, 6.5, 'redLamp');
    }

    // --- pickup pads and explosive barrels ---
    this.pads = [
      { x: 0, z: -9.5, kind: 'ammo' }, { x: 0, z: 9.5, kind: 'ammo' },
      { x: 9.5, z: 0, kind: 'med' }, { x: -9.5, z: 0, kind: 'med' },
      { x: -24, z: -20, kind: 'ammo' }, { x: -29.5, z: 19.7, y: CH, kind: 'med' },
      { x: 23, z: -18.5, kind: 'med' }, { x: 21, z: 27.5, kind: 'ammo' },
    ];
    this.barrelDefs = [
      [17.2, 22.4], [18.0, 23.3], [24.0, 23.2], [27.6, 22.6], [27.2, 18.0],
      [-14.6, -12.4], [11.6, -14.2], [-17.6, 15.6], [12.4, 14.0], [1.6, -21.0], [-23.6, 24.6], [31.0, -14.0],
    ];
    this.playerStart = { x: 0, y: 0, z: 17, yaw: 0 };
    // open places for a supply drop: room for the capsule and three rings around it
    const cand = [[-6, -20], [7, 21], [21, 6], [-21, -6], [-20, 8], [20, -7], [-6, 34], [6, -36], [34, -22], [-34, 22], [35, 21], [-35, -24], [-22, 36], [24, -36], [0, 20], [0, -18]];
    this.dropSites = cand.filter(([x, z]) => !this.overlap(x - 3.6, 0.05, z - 3.6, x + 3.6, 2.2, z + 3.6) && this.barrelDefs.every(([bx, bz]) => Math.hypot(bx - x, bz - z) > 4.6) && this.pads.every((q) => Math.hypot(q.x - x, q.z - z) > 4.6)).map(([x, z]) => ({ x, z }));
  }

  // height of the highest surface under (x, z) at or below y
  groundAt(x, z, y = 50) {
    let top = 0;
    for (const c of this.colliders) {
      if (c.off || c.max[1] > y + 0.01 || c.max[1] <= top) continue;
      if (x >= c.min[0] && x <= c.max[0] && z >= c.min[2] && z <= c.max[2]) top = c.max[1];
    }
    return top;
  }

  buildTerrain() {
    const Q = this.Q;
    // grid lines: dense along the cliffs around the arena, then growing toward the horizon
    const fine = Q.terrain >= 140 ? 2 : Q.terrain >= 100 ? 2.6 : 4;
    const side = [];
    for (let x = ARENA - 4; x < 150; x += fine) side.push(x);
    let x = 150, stepX = fine * 2;
    while (x < 4200) { side.push(x); x += stepX; stepX *= 1.12; }
    const coords = [...side.map((v) => -v).reverse(), -20, 0, 20, ...side];
    const N = coords.length - 1;
    const pos = new Float32Array((N + 1) * (N + 1) * 3);
    const col = new Float32Array((N + 1) * (N + 1) * 3);
    // The station sits on a saddle: a low rock-and-snow rim around the arena, slopes that
    // fall away into the valleys, and the high peaks far off.
    const H = (x, z) => {
      const d = Math.max(Math.abs(x), Math.abs(z)), dr = Math.hypot(x, z);
      if (d < ARENA + 0.8) return -0.05;
      const t = d - (ARENA + 0.8);
      // low rim of rock and drifted snow
      let h = smooth(0, 3.5, t) * (3.2 + fbm(x * 0.09, z * 0.09) * 1.6 + fbm(x * 0.03, z * 0.03) * 2.2);
      // the saddle falls away into the valleys ...
      h -= smooth(9, 240, t) * 420 * (0.8 + fbm(x * 0.003, z * 0.003) * 0.3);
      h += fbm(x * 0.02, z * 0.02) * 10 * smooth(8, 40, t);
      // ... and the high peaks stand two to four kilometres away
      h += ridge(x * 0.0009 + 4, z * 0.0009 - 2) * smooth(1300, 3000, dr) * 820;
      h += (fbm(x * 0.0025, z * 0.0025) * 0.5 + 0.5) * smooth(800, 2000, dr) * 300;
      // rock mounds behind the gate tunnels; the portal itself stays free
      for (const g of GATES) {
        const bx = g.x - g.dir[0] * 2.5, bz = g.z - g.dir[1] * 2.5;
        const o = -((x - bx) * g.dir[0] + (z - bz) * g.dir[1]);
        const lat = Math.abs((x - bx) * g.dir[1] - (z - bz) * g.dir[0]);
        if (o > 0 && lat < 16) h += 9 * (0.75 + fbm(x * 0.15, z * 0.15) * 0.5) * smooth(2.4, 6.5, o) * (1 - (lat / 16) ** 2) * Math.max(0, 1 - ((o - 9) / 17) ** 2);
      }
      return h;
    };
    let k = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const xx = coords[i], zz = coords[j];
      pos[k * 3] = xx; pos[k * 3 + 1] = H(xx, zz); pos[k * 3 + 2] = zz;
      k++;
    }
    const idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b2 = a + 1, c = a + N + 1, d = c + 1;
      // skip the hidden part under the arena floor
      if (Math.max(Math.abs(coords[i]), Math.abs(coords[i + 1])) < ARENA - 4 && Math.max(Math.abs(coords[j]), Math.abs(coords[j + 1])) < ARENA - 4) continue;
      idx.push(a, c, b2, b2, c, d);
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = g.attributes.normal;
    const rock = [new THREE.Color('#6b6762'), new THREE.Color('#7a7570'), new THREE.Color('#5a5753'), new THREE.Color('#827b72')];
    const snow = new THREE.Color('#eef3f8'), snow2 = new THREE.Color('#d6e0ec');
    const c = new THREE.Color();
    for (let v = 0; v < n.count; v++) {
      const y = pos[v * 3 + 1], ny = n.getY(v);
      const r = hash(pos[v * 3] * 0.21, pos[v * 3 + 2] * 0.21);
      // snow sticks where the slope allows it, and everywhere high up
      const snowy = ny > 0.73 + (r - 0.5) * 0.16;
      if (snowy) c.copy(r < 0.55 ? snow : snow2); else c.copy(rock[Math.floor(r * 4)]).multiplyScalar(0.85 + Math.min(0.3, y / 600));
      col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g = g.toNonIndexed();
    g.computeVertexNormals();
    const mat = this.Q.low
      ? new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = this.Q.shadows;
    this.scene.add(m);
  }

  buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sunVis: { value: 1 }, stars: { value: 0 }, fogCol: { value: new THREE.Color() }, storm: { value: 0 } },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), this.skyMat);
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.FogExp2('#d4e3f1', 0.00042);
  }

  buildLights() {
    const Q = this.Q;
    this.hemi = new THREE.HemisphereLight('#d2e3ff', '#8a93a0', 1.1);
    this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#fff1dc', 3));
    if (Q.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
      const cam = sun.shadow.camera;
      cam.left = -56; cam.right = 56; cam.top = 56; cam.bottom = -56; cam.near = 10; cam.far = 400;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.04;
    }
    this.scene.add(sun, sun.target);
    // floodlights on the four poles: real spot lights from medium quality up, always in the
    // scene (dark by day) so no material has to recompile when night falls
    this.floods = [];
    if (!Q.low) {
      for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
        const l = new THREE.SpotLight('#ffe6c2', 0, 48, 0.78, 0.65, 1.3);
        l.position.set(x, 7.9, z);
        l.target.position.set(x * 2.1, 0, z * 2.1);
        this.scene.add(l, l.target);
        l.target.updateMatrixWorld();
        this.floods.push(l);
      }
    }
  }

  buildSnowfall() {
    const n = this.Q.snow;
    if (!n) return;
    const pos = new Float32Array(n * 3), rnd = mulberry(5);
    this.flakes = { n, pos, seed: new Float32Array(n), box: 36 };
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rnd() - 0.5) * 72; pos[i * 3 + 1] = rnd() * 30; pos[i * 3 + 2] = (rnd() - 0.5) * 72;
      this.flakes.seed[i] = rnd() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const m = new THREE.PointsMaterial({ size: 0.09, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, color: '#ffffff', opacity: 0.85 });
    this.snowPts = new THREE.Points(g, m);
    this.snowPts.frustumCulled = false;
    this.scene.add(this.snowPts);
  }

  // k: 0 afternoon … 1 dusk
  setTime(k, force = false) {
    if (!force && Math.abs(k - (this.tod ?? -1)) < 0.002) return;
    this.tod = k;
    let a = TOD[0], b = TOD[TOD.length - 1];
    for (let i = 0; i < TOD.length - 1; i++) if (k >= TOD[i].k && k <= TOD[i + 1].k) { a = TOD[i]; b = TOD[i + 1]; break; }
    const t = b.k > a.k ? smooth(0, 1, (k - a.k) / (b.k - a.k)) : 0;
    const L = (x, y) => x + (y - x) * t;
    const C = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), t);
    const elev = THREE.MathUtils.degToRad(L(a.elev, b.elev)), az = THREE.MathUtils.degToRad(L(a.azim, b.azim));
    this.sunDir = new THREE.Vector3(Math.cos(elev) * Math.sin(az), Math.sin(elev), Math.cos(elev) * Math.cos(az));
    this.sun.color.copy(C(a.sun, b.sun));
    this.sun.intensity = L(a.si, b.si) * (this.Q.low ? 0.85 : 1);
    this.sun.position.copy(this.sunDir).multiplyScalar(200);
    this.sun.target.position.set(0, 0, 0);
    this.sun.target.updateMatrixWorld();
    this.hemi.color.copy(C(a.hs, b.hs));
    this.hemi.groundColor.copy(C(a.hg, b.hg));
    this.hemi.intensity = L(a.hi, b.hi);
    const u = this.skyMat.uniforms;
    u.top.value.copy(C(a.top, b.top));
    u.hor.value.copy(C(a.hor, b.hor));
    u.sunDir.value.copy(this.sunDir);
    u.sunCol.value.copy(this.sun.color);
    u.sunVis.value = k > 0.9 ? 0.25 : 1; // a pale moon at dusk
    u.stars.value = smooth(1.0, NIGHT, k);
    const fog = C(a.fog, b.fog);
    this.fogBase = fog.clone();
    const st = this.storm || 0;
    // a storm greys everything out: fog colour toward a cold white (darker at night)
    if (st > 0) fog.lerp(new THREE.Color('#c9d3de').multiplyScalar(1 - smooth(0.6, NIGHT, k) * 0.8), st * 0.75);
    this.scene.fog.color.copy(fog);
    this.scene.fog.density = 0.00042 + st * st * 0.024;
    u.fogCol.value.copy(fog);
    u.storm.value = st * 0.92;
    this.sun.intensity *= 1 - st * 0.55;
    const win = L(a.win, b.win), lamp = L(a.lamp, b.lamp);
    this.lampLevel = lamp;
    this.mats.glass.emissiveIntensity = win * (this.Q.bloom ? 1.6 : 1);
    this.mats.lamp.color.set('#fff4dc').multiplyScalar(0.6 + lamp * (this.Q.bloom ? 2.2 : 0.7));
    const on = smooth(0.85, NIGHT, k);
    for (const l of this.floods) l.intensity = on * 260;
  }

  // 0 calm … 1 full snowstorm
  setStorm(k) {
    if (Math.abs(k - (this.storm || 0)) < 0.004) return;
    this.storm = k;
    this.setTime(this.tod, true);
  }

  update(dt, cam) {
    for (const f of this.anim) f(dt);
    const F = this.flakes;
    if (F) {
      const p = F.pos, B = F.box, st = this.storm || 0;
      const wind = 0.6 + st * 13, fall = 1 + st * 2.2;
      this.snowPts.material.size = 0.09 + st * 0.09;
      this.snowPts.material.opacity = 0.85 + st * 0.15;
      for (let i = 0; i < F.n; i++) {
        const o = i * 3, s = F.seed[i];
        p[o] += Math.sin(s + p[o + 1] * 0.4) * 0.35 * dt + wind * (0.8 + (s % 0.4)) * dt;
        p[o + 1] -= (0.9 + (s % 1) * 0.6) * fall * dt;
        p[o + 2] += Math.cos(s * 1.3 + p[o + 1] * 0.3) * 0.3 * dt;
        // keep the flakes in a box around the camera
        if (p[o + 1] < cam.y - 8) p[o + 1] += 30;
        if (p[o] < cam.x - B) p[o] += B * 2; else if (p[o] > cam.x + B) p[o] -= B * 2;
        if (p[o + 2] < cam.z - B) p[o + 2] += B * 2; else if (p[o + 2] > cam.z + B) p[o + 2] -= B * 2;
        if (p[o + 1] > cam.y + 24) p[o + 1] -= 30;
      }
      this.snowPts.geometry.attributes.position.needsUpdate = true;
    }
    this.sky.position.copy(cam);
  }

  // ---------- queries ----------
  // Nearest hit of a ray against the boxes; fills `out` and returns it, or null.
  raycast(ox, oy, oz, dx, dy, dz, tmax, out = {}, skipDynamic = false) {
    let best = tmax, hit = null, hn = 0;
    const C = this.colliders;
    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      if (c.off || (skipDynamic && c.dynamic)) continue;
      let t0 = 0, t1 = best, axis = -1, sign = 0;
      // slab test on x, y, z
      for (let a = 0; a < 3; a++) {
        const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz;
        const mn = c.min[a], mx = c.max[a];
        if (Math.abs(d) < 1e-9) { if (o < mn || o > mx) { t0 = 1; t1 = 0; break; } continue; }
        const inv = 1 / d;
        let tn = (mn - o) * inv, tf = (mx - o) * inv, s = -1;
        if (tn > tf) { const tmp = tn; tn = tf; tf = tmp; s = 1; }
        if (tn > t0) { t0 = tn; axis = a; sign = s; }
        if (tf < t1) t1 = tf;
        if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < best) { best = t0; hit = c; hn = axis * 2 + (sign > 0 ? 1 : 0); }
    }
    if (!hit) return null;
    out.t = best;
    out.x = ox + dx * best; out.y = oy + dy * best; out.z = oz + dz * best;
    const axis = hn >> 1;
    out.nx = axis === 0 ? (hn & 1 ? 1 : -1) : 0;
    out.ny = axis === 1 ? (hn & 1 ? 1 : -1) : 0;
    out.nz = axis === 2 ? (hn & 1 ? 1 : -1) : 0;
    if (axis < 0) { out.nx = -dx; out.ny = -dy; out.nz = -dz; } // started inside
    out.c = hit;
    out.mat = hit.mat;
    return out;
  }

  // Free line between two points (line of sight).
  clear(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return true;
    return !this.raycast(ax, ay, az, dx / len, dy / len, dz / len, len - 0.05, this._los || (this._los = {}), true);
  }

  // All colliders overlapping the box (into `out`).
  overlapAll(x0, y0, z0, x1, y1, z1, out) {
    out.length = 0;
    const C = this.colliders;
    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      if (c.off) continue;
      if (x1 > c.min[0] && x0 < c.max[0] && y1 > c.min[1] && y0 < c.max[1] && z1 > c.min[2] && z0 < c.max[2]) out.push(c);
    }
    return out;
  }

  // First collider overlapping the box.
  overlap(x0, y0, z0, x1, y1, z1) {
    const C = this.colliders;
    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      if (c.off) continue;
      if (x1 > c.min[0] && x0 < c.max[0] && y1 > c.min[1] && y0 < c.max[1] && z1 > c.min[2] && z0 < c.max[2]) return c;
    }
    return null;
  }
}
