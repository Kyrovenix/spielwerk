// Rendering of the open world: terrain in 1.5 km tiles with four levels of detail, sea, sky
// with sun and day-night cycle, clouds, rain, trees near the camera, towns, the port,
// airports with runway markings and lights, roads, landmarks and mission markers.
// The ground data itself comes from terrain.js, so what you see is what you collide with.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLD, HALF, N, CELL, AIRPORTS, APRON, ROADS, POIS, TREE_CELL, treeInCell, rwPoint, surfaceType } from './terrain.js';
import { makeNoise } from './noise.js';
import { smooth, clamp, lerp, rng } from './math.js';

export const QUALITY = {
  low: { name: 'Niedrig', shadows: false, shadowSize: 1024, treeDist: 2400, lod: [1500, 3200, 7000], clouds: 0.5, pixel: 1, water: false },
  medium: { name: 'Mittel', shadows: true, shadowSize: 2048, treeDist: 3800, lod: [2200, 5000, 10000], clouds: 0.8, pixel: 1.5, water: true },
  high: { name: 'Hoch', shadows: true, shadowSize: 4096, treeDist: 5200, lod: [3200, 7000, 14000], clouds: 1, pixel: 2, water: true },
};

export const WEATHER = {
  clear: { name: 'Klarer Himmel', wind: 2, gust: 0.5, turb: 0.1, clouds: 0.25, fog: 0, rain: 0, vis: 22000 },
  breeze: { name: 'Leichter Wind', wind: 6, gust: 2, turb: 0.4, clouds: 0.45, fog: 0, rain: 0, vis: 18000 },
  windy: { name: 'Starker Wind', wind: 13, gust: 6, turb: 1.2, clouds: 0.6, fog: 0, rain: 0, vis: 15000 },
  rain: { name: 'Regen', wind: 7, gust: 4, turb: 0.8, clouds: 1, fog: 0.4, rain: 1, vis: 6000 },
  fog: { name: 'Nebel', wind: 1.5, gust: 0.5, turb: 0.1, clouds: 0.3, fog: 1, rain: 0, vis: 1400 },
};

const CHUNK = 1500;
const TREE_TILE = 1000;
const NCH = Math.round(WORLD / CHUNK); // 16
const SEGS = [64, 32, 16, 8];
const noise = makeNoise(4242);

export class World {
  constructor(renderer, terrain, quality = 'medium') {
    this.renderer = renderer;
    this.T = terrain;
    this.Q = QUALITY[quality] || QUALITY.medium;
    this.scene = new THREE.Scene();
    this.time = 10; // hours
    this.weather = WEATHER.clear;
    this.markers = new Set();
    this.chunks = [];
    this.treeChunks = new Map();
    this.treeQueue = [];
    this.lodT = 0;
    this.t = 0;
    this.envT = 99;
    this.buildLights();
    this.buildSky();
    this.buildTerrain();
    this.buildWater();
    this.buildAirports();
    this.buildRoads();
    this.buildBuildings();
    this.buildTrees();
    this.buildClouds();
    this.buildRain();
    this.buildStars();
    this.setTime(this.time);
  }

  // ---------- light and sky ----------
  buildLights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#5b5a40', 0.9);
    s.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff3dd', 2.6);
    this.sun.castShadow = this.Q.shadows;
    const sc = this.sun.shadow.camera;
    sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
    this.sun.shadow.mapSize.set(this.Q.shadowSize, this.Q.shadowSize);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.04;
    s.add(this.sun, this.sun.target);
    this.fog = new THREE.Fog('#b9d3ec', 2000, 20000);
    s.fog = this.fog;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
  }

  buildSky() {
    const sky = new Sky();
    sky.scale.setScalar(45000);
    const u = sky.material.uniforms;
    u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
    sky.material.fog = false;
    this.sky = sky;
    this.scene.add(sky);
    this.skyScene = new THREE.Scene();
    this.skyEnv = new Sky();
    this.skyEnv.scale.setScalar(1000);
    this.skyScene.add(this.skyEnv);
  }

  buildStars() {
    const r = rng(77), n = 1800, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * s * 30000, Math.abs(u) * 30000, Math.sin(a) * s * 30000], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  // h: 0..24
  setTime(h) {
    this.time = ((h % 24) + 24) % 24;
    const a = ((this.time - 6) / 12) * Math.PI;
    const tilt = 62 * Math.PI / 180;
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * Math.sin(tilt), Math.sin(a) * Math.cos(tilt) * 0.6 + 0.25).normalize();
    this.sunDir = dir;
    const el = dir.y; // -1..1
    this.sky.material.uniforms.sunPosition.value.copy(dir);
    this.skyEnv.material.uniforms.sunPosition.value.copy(dir);
    const day = smooth((el + 0.06) / 0.25);
    const dusk = smooth(1 - Math.abs(el - 0.05) / 0.22) * 0.9;
    this.day = day; this.dusk = dusk;
    const sunCol = new THREE.Color('#fff4e2').lerp(new THREE.Color('#ff9a52'), dusk * 0.8);
    this.sun.color.copy(sunCol);
    this.sun.intensity = 3.0 * day * (1 - this.weather.clouds * 0.45) + 0.02;
    this.hemi.intensity = 0.25 + 0.85 * day;
    this.hemi.color.set('#cfe3ff').lerp(new THREE.Color('#ffcf9c'), dusk * 0.5).lerp(new THREE.Color('#3c4a6b'), 1 - day);
    this.hemi.groundColor.set('#6a6248').lerp(new THREE.Color('#1a1c22'), 1 - day);
    // fog colour follows the horizon of the sky
    const base = new THREE.Color('#bcd5ee').lerp(new THREE.Color('#e9b07c'), dusk * 0.7).lerp(new THREE.Color('#0b1322'), 1 - day);
    const grey = new THREE.Color('#9aa5b1').lerp(new THREE.Color('#1a1f27'), 1 - day);
    base.lerp(grey, Math.max(this.weather.fog, this.weather.rain * 0.8) * 0.85);
    this.fog.color.copy(base);
    this.horizon = base;
    this.stars.material.opacity = (1 - day) * (1 - this.weather.clouds * 0.7);
    this.sky.visible = day > 0.02;
    this.scene.background = base.clone().multiplyScalar(day > 0.02 ? 1 : 1);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 3 + this.weather.clouds * 7;
    u.rayleigh.value = 1.2 + this.weather.fog * 2;
    if (this.cloudMat) {
      this.cloudMat.uniforms.uSun.value.copy(dir);
      this.cloudMat.uniforms.uLight.value.copy(new THREE.Color('#ffffff').lerp(new THREE.Color('#ffb27a'), dusk * 0.8)).multiplyScalar(0.15 + 0.95 * day);
      this.cloudMat.uniforms.uShade.value.copy(new THREE.Color('#9fb0c8').lerp(new THREE.Color('#5b6474'), this.weather.rain)).multiplyScalar(0.12 + 0.8 * day);
    }
    // lights at night
    const night = 1 - day;
    if (this.lightMats) for (const m of this.lightMats) m.opacity = clamp(night * 1.2, 0, 1);
    if (this.windowMat) this.windowMat.emissiveIntensity = night * 1.1;
    this.envT = 99;
    this.exposure = 0.62 + 0.25 * (1 - day);
  }

  setWeather(key) {
    this.weatherKey = WEATHER[key] ? key : 'clear';
    this.weather = WEATHER[this.weatherKey];
    this.setTime(this.time);
    this.layoutClouds();
    this.rain.visible = this.weather.rain > 0;
  }

  updateEnv() {
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.skyScene, 0, 1, 2000);
    this.scene.environment = this.envRT.texture;
    if (this.water) this.water.material.envMapIntensity = 0.6 + 0.4 * this.day;
  }

  // ---------- terrain ----------
  buildTerrain() {
    this.terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, map: this.detailTexture() });
    this.terrainMat.onBeforeCompile = (sh) => {
      // world-space detail texture so tiles of all sizes match
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (modelMatrix * vec4(position, 1.0)).xz / 38.0;\n#endif');
    };
    this.terrainGroup = new THREE.Group();
    this.scene.add(this.terrainGroup);
    for (let j = 0; j < NCH; j++) for (let i = 0; i < NCH; i++) {
      const c = { i, j, x0: -HALF + i * CHUNK, z0: -HALF + j * CHUNK, lod: -1, meshes: [], mesh: null };
      c.cx = c.x0 + CHUNK / 2; c.cz = c.z0 + CHUNK / 2;
      this.chunks.push(c);
    }
  }

  detailTexture() {
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d'), img = x.createImageData(S, S);
    const r = rng(99);
    // tileable value noise in four octaves (wraps at the edges)
    const oct = [8, 16, 32, 64].map((n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r(); return { n, g }; });
    const val = (o, u, v) => {
      const fx = u * o.n, fy = v * o.n, i = Math.floor(fx), j = Math.floor(fy), tx = smooth(fx - i), ty = smooth(fy - j);
      const at = (a, b) => o.g[((b % o.n) + o.n) % o.n * o.n + ((a % o.n) + o.n) % o.n];
      return lerp(lerp(at(i, j), at(i + 1, j), tx), lerp(at(i, j + 1), at(i + 1, j + 1), tx), ty);
    };
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      let v = 0, w = 0.5, s = 0;
      for (const o of oct) { v += val(o, i / S, j / S) * w; s += w; w *= 0.6; }
      v = v / s - 0.5;
      const g = 214 + v * 70;
      const k = (j * S + i) * 4;
      img.data[k] = g; img.data[k + 1] = g; img.data[k + 2] = g; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  colorAt(x, z, h, ny, out) {
    const T = this.T;
    let r, g, b;
    const n1 = noise.fbm(x / 600, z / 600, 3), n2 = noise.n2(x / 90, z / 90);
    const type = surfaceType(x, z, h, ny);
    if (h < -1) { const d = clamp(-h / 60, 0, 1); r = lerp(0.62, 0.2, d); g = lerp(0.58, 0.32, d); b = lerp(0.42, 0.36, d); }
    else if (type === 'sand') { r = 0.82; g = 0.76; b = 0.58; }
    else if (type === 'snow') { r = 0.93; g = 0.95; b = 0.98; }
    else if (type === 'rock') { const k = 0.4 + 0.08 * n1 + 0.04 * n2; r = k + 0.05; g = k + 0.02; b = k - 0.03; }
    else {
      // grass to alpine meadow; darker under forests
      const alp = smooth((h - 900) / 900);
      // fields and meadows: low-frequency patches of yellower and browner green
      const fld = noise.n2(x / 420 + 31, z / 420 - 17), dry = smooth((fld - 0.2) / 0.5) * (1 - alp) * smooth((h - 15) / 40);
      r = lerp(0.31, 0.42, alp) + 0.05 * n1 + 0.14 * dry; g = lerp(0.45, 0.46, alp) + 0.05 * n1 + 0.02 * n2 + 0.03 * dry; b = lerp(0.19, 0.28, alp) + 0.02 * n1 + 0.02 * dry;
      const f = this.forestAt(x, z, h);
      if (f > 0) { r = lerp(r, 0.13, f * 0.85); g = lerp(g, 0.27, f * 0.85); b = lerp(b, 0.12, f * 0.85); }
      if (ny < 0.74) { const k = smooth((0.74 - ny) / 0.08); r = lerp(r, 0.47, k); g = lerp(g, 0.44, k); b = lerp(b, 0.38, k); }
    }
    void T;
    // the colours above are picked in sRGB; vertex colours are linear
    out[0] = Math.pow(clamp(r, 0, 1), 2.2); out[1] = Math.pow(clamp(g, 0, 1), 2.2); out[2] = Math.pow(clamp(b, 0, 1), 2.2);
  }

  forestAt(x, z, h) {
    if (h < 4 || h > 1900) return 0;
    const ns = this.forestNoise || (this.forestNoise = makeNoise(7741));
    const f = ns.fbm(x / 1700, z / 1700, 4) + 0.35 * ns.n2(x / 340, z / 340);
    return smooth((f - 0.02) / 0.25) * (1 - smooth((h - 1500) / 400)) * 0.95;
  }

  chunkGeometry(c, lod) {
    const seg = SEGS[lod], step = CHUNK / seg, T = this.T;
    const n = seg + 1;
    const verts = n * n + seg * 4 * 2;
    const pos = new Float32Array(verts * 3), col = new Float32Array(verts * 3), nor = new Float32Array(verts * 3);
    const idx = [];
    const tmp = [0, 0, 0];
    let k = 0;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const x = c.x0 + i * step, z = c.z0 + j * step;
      const h = T.mapHeight(x, z);
      const e = Math.max(step, CELL);
      const hx = T.mapHeight(x + e, z) - T.mapHeight(x - e, z), hz = T.mapHeight(x, z + e) - T.mapHeight(x, z - e);
      let nx = -hx, ny = 2 * e, nz = -hz; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      pos[k * 3] = x - c.cx; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z - c.cz;
      nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
      this.colorAt(x, z, h, ny, tmp);
      // valleys a little darker, ridges a little lighter: reads the relief from far away
      const R = 70, avg = (T.mapHeight(x + R, z) + T.mapHeight(x - R, z) + T.mapHeight(x, z + R) + T.mapHeight(x, z - R)) / 4;
      const sh = h > 0 ? clamp(1 + (h - avg) * 0.006, 0.72, 1.18) : 1;
      tmp[0] *= sh; tmp[1] *= sh; tmp[2] *= sh;
      col[k * 3] = tmp[0]; col[k * 3 + 1] = tmp[1]; col[k * 3 + 2] = tmp[2];
      k++;
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = j * n + i, b = a + 1, cc = a + n, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
    // skirts hide cracks between tiles of different detail
    const edge = (list) => {
      const start = k;
      for (const vi of list) {
        pos[k * 3] = pos[vi * 3]; pos[k * 3 + 1] = pos[vi * 3 + 1] - 25; pos[k * 3 + 2] = pos[vi * 3 + 2];
        nor[k * 3] = nor[vi * 3]; nor[k * 3 + 1] = nor[vi * 3 + 1]; nor[k * 3 + 2] = nor[vi * 3 + 2];
        col[k * 3] = col[vi * 3]; col[k * 3 + 1] = col[vi * 3 + 1]; col[k * 3 + 2] = col[vi * 3 + 2];
        k++;
      }
      for (let q = 0; q < list.length - 1; q++) { const a = list[q], b = list[q + 1], c2 = start + q, d = start + q + 1; idx.push(a, b, c2, b, d, c2, a, c2, b, b, c2, d); }
    };
    const top = [], bot = [], left = [], right = [];
    for (let i = 0; i <= seg; i++) { top.push(i); bot.push(seg * n + i); left.push(i * n); right.push(i * n + seg); }
    edge(top); edge(bot); edge(left); edge(right);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, k * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, k * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, k * 3), 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  updateLod(cam, budget = 6) {
    const L = this.Q.lod;
    let built = 0;
    const order = this.chunks.map((c) => ({ c, d: Math.hypot(c.cx - cam.x, c.cz - cam.z) })).sort((a, b) => a.d - b.d);
    for (const { c, d } of order) {
      const lod = d < L[0] ? 0 : d < L[1] ? 1 : d < L[2] ? 2 : 3;
      if (lod === c.lod) continue;
      if (!c.meshes[lod]) {
        if (built >= budget && c.lod >= 0) continue;
        const m = new THREE.Mesh(this.chunkGeometry(c, lod), this.terrainMat);
        m.position.set(c.cx, 0, c.cz);
        m.receiveShadow = this.Q.shadows && lod <= 1;
        m.matrixAutoUpdate = false; m.updateMatrix();
        c.meshes[lod] = m;
        built++;
      }
      if (c.mesh) this.terrainGroup.remove(c.mesh);
      c.mesh = c.meshes[lod];
      this.terrainGroup.add(c.mesh);
      c.lod = lod;
      // free detailed tiles that are far away
      for (let l = 0; l < 2; l++) if (l < lod - 1 && c.meshes[l]) { c.meshes[l].geometry.dispose(); c.meshes[l] = null; }
    }
    return built;
  }

  // ---------- sea ----------
  buildWater() {
    const S = 128, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const x = cv.getContext('2d'), img = x.createImageData(S, S), nz = makeNoise(5);
    const hgt = (i, j) => { const a = (i / S) * Math.PI * 2, b = (j / S) * Math.PI * 2; return nz.n2(Math.cos(a) * 3, Math.sin(a) * 3 + Math.cos(b) * 3) + 0.5 * nz.n2(Math.sin(b) * 7 + 3, Math.cos(b) * 7 + Math.sin(a) * 2); };
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const dx = hgt(i + 1, j) - hgt(i - 1, j), dy = hgt(i, j + 1) - hgt(i, j - 1);
      const k = (j * S + i) * 4;
      img.data[k] = 128 + dx * 90; img.data[k + 1] = 128 + dy * 90; img.data[k + 2] = 255; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const nt = new THREE.CanvasTexture(cv);
    nt.wrapS = nt.wrapT = THREE.RepeatWrapping;
    nt.repeat.set(900, 900);
    const mat = new THREE.MeshStandardMaterial({ color: '#1d5c86', roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.84, normalMap: this.Q.water ? nt : null, normalScale: new THREE.Vector2(0.35, 0.35) });
    mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 1;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), mat);
    w.rotation.x = -Math.PI / 2;
    w.position.y = 0;
    w.receiveShadow = this.Q.shadows;
    w.renderOrder = 1;
    this.water = w;
    this.waterTex = nt;
    this.scene.add(w);
  }

  // ---------- airports ----------
  runwayTexture(ap) {
    const c = document.createElement('canvas');
    const L = ap.len, Wd = ap.wid;
    const px = 4; // pixels per metre across
    c.width = Math.round(Wd * px); c.height = 1024;
    const x = c.getContext('2d');
    const grass = ap.surface === 'grass', gravel = ap.surface === 'gravel';
    x.fillStyle = grass ? '#5f8a3e' : gravel ? '#9a8f7d' : '#3a3d42';
    x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * (grass ? 0.12 : 0.06)})`; x.fillRect(Math.random() * c.width, Math.random() * c.height, 1 + Math.random() * 3, 1 + Math.random() * 6); }
    const mpp = L / c.height; // metres per pixel along
    const Y = (m) => c.height - m / mpp; // distance from the start threshold
    x.fillStyle = grass || gravel ? 'rgba(255,255,255,0.85)' : '#eef0f2';
    if (!grass && !gravel) {
      // threshold bars, numbers area, centre line, touchdown zone
      const bars = Math.max(4, Math.min(12, Math.floor(Wd / 4)));
      for (const end of [0, 1]) {
        for (let i = 0; i < bars; i++) {
          const bx = (c.width / bars) * (i + 0.2);
          const y0 = end ? Y(L - 6) : Y(36), y1 = end ? Y(L - 36) : Y(6);
          x.fillRect(bx, Math.min(y0, y1), (c.width / bars) * 0.6, Math.abs(y1 - y0));
        }
        for (const d of [150, 300]) for (const s of [-1, 1]) {
          const ym = end ? Y(L - d) : Y(d);
          x.fillRect(c.width / 2 + s * Wd * 0.28 * px - 4 * px / 2, ym - 22 / mpp, 4 * px * 0.7, 22 / mpp);
        }
      }
      for (let m = 60; m < L - 60; m += 50) x.fillRect(c.width / 2 - 0.45 * px, Y(m + 30), 0.9 * px, 30 / mpp);
      x.fillRect(px * 0.6, 0, px * 0.6, c.height); x.fillRect(c.width - px * 1.2, 0, px * 0.6, c.height);
    } else {
      // corner markers of a grass strip
      for (let m = 0; m < L; m += 60) { x.fillRect(0, Y(m + 3), px * 1.5, 3 / mpp); x.fillRect(c.width - px * 1.5, Y(m + 3), px * 1.5, 3 / mpp); }
      x.fillRect(0, Y(4), c.width, 4 / mpp); x.fillRect(0, Y(L), c.width, 4 / mpp);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  }

  buildAirports() {
    const g = new THREE.Group();
    this.scene.add(g);
    const apronMat = new THREE.MeshStandardMaterial({ color: '#4a4e55', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const lightPts = [], lightCol = [];
    const addLight = (p, y, c) => { lightPts.push(p.x, y, p.z); lightCol.push(c.r, c.g, c.b); };
    const white = new THREE.Color('#fff2c8'), green = new THREE.Color('#5dff7a'), red = new THREE.Color('#ff4a3a'), blue = new THREE.Color('#5aa8ff');
    for (const ap of AIRPORTS) {
      const rot = -ap.hdg * Math.PI / 180;
      if (ap.type === 'water') {
        // buoys marking the landing lane
        const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(1.1, 10, 6), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), 24);
        let k = 0;
        for (let i = 0; i < 12; i++) for (const s of [-1, 1]) {
          const p = rwPoint(ap, -ap.len / 2 + (i * ap.len) / 11, (s * ap.wid) / 2);
          const m = new THREE.Matrix4().makeTranslation(p.x, 0.3, p.z);
          bm.setMatrixAt(k, m); bm.setColorAt(k, new THREE.Color(i % 2 ? '#ffd23a' : '#e43d30'));
          k++;
          if (i % 3 === 0) addLight(p, 1.8, s < 0 ? red : green);
        }
        g.add(bm);
        // floating dock
        const dp = rwPoint(ap, -ap.len * 0.2, ap.wid / 2 + 90);
        const dock = new THREE.Mesh(new THREE.BoxGeometry(70, 1.2, 8), new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.9 }));
        dock.position.set(dp.x, 0.3, dp.z); dock.rotation.y = rot + Math.PI / 2;
        dock.receiveShadow = true;
        g.add(dock);
        continue;
      }
      const tex = this.runwayTexture(ap);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
      const rw = new THREE.Mesh(new THREE.PlaneGeometry(ap.wid, ap.len), mat);
      rw.rotation.x = -Math.PI / 2;
      const holder = new THREE.Group();
      holder.position.set(ap.x, ap.elev + 0.06, ap.z);
      holder.rotation.y = rot;
      holder.add(rw);
      rw.receiveShadow = this.Q.shadows;
      // apron and taxiway
      if (ap.surface === 'asphalt') {
        const apron = new THREE.Mesh(new THREE.PlaneGeometry(APRON.depth, ap.len * APRON.len), apronMat);
        apron.rotation.x = -Math.PI / 2;
        apron.position.set(ap.wid / 2 + APRON.off + APRON.depth / 2, 0.02, 0);
        apron.receiveShadow = this.Q.shadows;
        holder.add(apron);
        const taxi = new THREE.Mesh(new THREE.PlaneGeometry(APRON.off + 10, 22), apronMat);
        taxi.rotation.x = -Math.PI / 2;
        taxi.position.set(ap.wid / 2 + APRON.off / 2, 0.01, -ap.len * 0.15);
        holder.add(taxi);
        const taxi2 = taxi.clone(); taxi2.position.z = ap.len * 0.15; holder.add(taxi2);
      }
      g.add(holder);
      // runway edge and end lights
      for (let a = -ap.len / 2; a <= ap.len / 2; a += 60) for (const s of [-1, 1]) addLight(rwPoint(ap, a, (s * ap.wid) / 2 + s), ap.elev + 0.5, white);
      for (let b = -ap.wid / 2; b <= ap.wid / 2; b += 4) { addLight(rwPoint(ap, -ap.len / 2 - 2, b), ap.elev + 0.5, green); addLight(rwPoint(ap, ap.len / 2 + 2, b), ap.elev + 0.5, red); }
      if (ap.surface === 'asphalt') for (let a = -ap.len * 0.25; a < ap.len * 0.25; a += 30) addLight(rwPoint(ap, a, ap.wid / 2 + APRON.off - 4), ap.elev + 0.4, blue);
      // windsock
      const wp = rwPoint(ap, -ap.len * 0.35, -ap.wid / 2 - 30);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 6), new THREE.MeshStandardMaterial({ color: '#dddddd' }));
      pole.position.set(wp.x, ap.elev + 3, wp.z);
      g.add(pole);
      const sock = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 10, 1, true), new THREE.MeshStandardMaterial({ color: '#ff7a1a', side: THREE.DoubleSide }));
      sock.geometry.rotateX(-Math.PI / 2); sock.geometry.translate(0, 0, 1.6);
      sock.position.set(wp.x, ap.elev + 5.6, wp.z);
      g.add(sock);
      (this.socks || (this.socks = [])).push(sock);
    }
    // all airport lights as one point cloud
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lightPts, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(lightCol, 3));
    const lm = new THREE.PointsMaterial({ size: 3.2, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: false, fog: false });
    const pts = new THREE.Points(lg, lm);
    pts.frustumCulled = false;
    g.add(pts);
    this.lightMats = [lm];
    this.airportGroup = g;
  }

  buildRoads() {
    const T = this.T, verts = [], idx = [];
    for (const r of ROADS) {
      const pts = [];
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 18);
        for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      }
      pts.push(r.pts[r.pts.length - 1]);
      const base = verts.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i];
        const [px, pz] = pts[Math.max(0, i - 1)], [qx, qz] = pts[Math.min(pts.length - 1, i + 1)];
        let dx = qx - px, dz = qz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const nx = -dz * 4, nz = dx * 4;
        for (const s of [-1, 1]) { const xx = x + nx * s, zz = z + nz * s; verts.push(xx, Math.max(0.3, T.mapHeight(xx, zz)) + 0.35, zz); }
        if (i < pts.length - 1) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#45484d', roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = this.Q.shadows;
    this.scene.add(m);
  }

  // ---------- buildings ----------
  buildBuildings() {
    const list = this.T.layout.buildings;
    const kinds = {};
    for (const b of list) (kinds[b.kind] || (kinds[b.kind] = [])).push(b);
    const R = rng(31);
    const g = new THREE.Group();
    this.scene.add(g);
    const winTex = this.windowTexture();
    this.windowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: winTex, emissive: '#ffd99a', emissiveMap: winTex, emissiveIntensity: 0, roughness: 0.8 });
    const house = { body: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), roof: (() => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 0.45); s.lineTo(-0.5, 0); const e = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); e.translate(0, 0, -0.5); return e; })() };
    const inst = (geo, mat, arr, mfn, cfn, shadow = true) => {
      if (!arr.length) return null;
      const m = new THREE.InstancedMesh(geo, mat, arr.length);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      arr.forEach((b, i) => {
        const [px, py, pz, sx, sy, sz, ry] = mfn(b);
        Q.setFromAxisAngle(up, ry); P.set(px, py, pz); S.set(sx, sy, sz);
        m.setMatrixAt(i, M.compose(P, Q, S));
        if (cfn) m.setColorAt(i, cfn(b));
      });
      m.castShadow = shadow && this.Q.shadows; m.receiveShadow = this.Q.shadows;
      m.computeBoundingSphere();
      g.add(m);
      return m;
    };
    const wall = ['#e8dfd2', '#f1ece4', '#d9c9b1', '#c9d2d9', '#e6d3c1', '#f4efe9', '#d8c3a5'];
    const roofs = ['#9a4a35', '#7d3b2c', '#5e5a57', '#8a5b3c'];
    const houses = kinds.house || [];
    inst(house.body, this.windowMat, houses, (b) => [b.x, b.y, b.z, b.w, b.h, b.d, b.rot], (b) => new THREE.Color(wall[Math.floor(b.color * wall.length)]));
    inst(house.roof, new THREE.MeshStandardMaterial({ roughness: 0.8 }), houses, (b) => [b.x, b.y + b.h, b.z, b.w * 1.06, b.w * 0.9, b.d * 1.06, b.rot], () => new THREE.Color(roofs[Math.floor(R() * roofs.length)]));
    inst(house.body, this.windowMat, kinds.tower ? kinds.tower.filter((b) => !b.ap) : [], (b) => [b.x, b.y, b.z, b.w, b.h, b.d, b.rot], (b) => new THREE.Color(['#c9d0d8', '#aeb8c3', '#d8d2c6', '#9fb2c4'][Math.floor(b.color * 4)]));
    const metal = new THREE.MeshStandardMaterial({ color: '#c4ccd4', roughness: 0.55, metalness: 0.5 });
    const ware = [...(kinds.warehouse || []), ...(kinds.terminal || [])];
    inst(house.body, metal, ware, (b) => [b.x, b.y, b.z, b.w, b.h, b.d, b.rot], (b) => new THREE.Color(b.kind === 'terminal' ? '#e9eef3' : ['#c9ced4', '#b7c3cf', '#d6d0c2', '#a9b6a4'][Math.floor(R() * 4)]));
    // glass band on terminals
    inst(house.body, new THREE.MeshStandardMaterial({ color: '#28445f', roughness: 0.1, metalness: 0.7 }), kinds.terminal || [], (b) => [b.x, b.y + b.h * 0.35, b.z, b.w * 1.01, b.h * 0.3, b.d * 1.01, b.rot]);
    // hangars: arched roof
    const arch = new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
    const hang = kinds.hangar || [];
    inst(house.body, metal, hang, (b) => [b.x, b.y, b.z, b.w, b.h * 0.55, b.d, b.rot], () => new THREE.Color('#d2d8de'));
    inst(arch, metal, hang, (b) => [b.x, b.y + b.h * 0.55, b.z, b.d, b.h * 0.9, b.w, b.rot + Math.PI / 2], (b) => new THREE.Color(b.main ? '#2f7de1' : '#9fa9b3'));
    // control towers
    const twr = (kinds.tower || []).filter((b) => b.ap);
    inst(new THREE.CylinderGeometry(0.35, 0.45, 1, 10).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#e7ebef', roughness: 0.7 }), twr, (b) => [b.x, b.y, b.z, b.w, b.h, b.d, 0]);
    inst(new THREE.CylinderGeometry(0.75, 0.55, 1, 10), new THREE.MeshStandardMaterial({ color: '#2a4660', roughness: 0.1, metalness: 0.7 }), twr, (b) => [b.x, b.y + b.h, b.z, b.w, 4, b.d, 0]);
    // tanks, huts, containers, cranes
    inst(new THREE.CylinderGeometry(0.5, 0.5, 1, 18).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.5, metalness: 0.4 }), kinds.tank || [], (b) => [b.x, b.y, b.z, b.w, b.h, b.d, 0]);
    inst(house.body, new THREE.MeshStandardMaterial({ color: '#8c6a4a', roughness: 0.9 }), kinds.hut || [], (b) => [b.x, b.y, b.z, b.w, b.h, b.d, b.rot]);
    inst(house.roof, new THREE.MeshStandardMaterial({ color: '#5b3a2b', roughness: 0.9 }), kinds.hut || [], (b) => [b.x, b.y + b.h, b.z, b.w * 1.1, b.w * 0.6, b.d * 1.1, b.rot]);
    const cont = [];
    for (const b of kinds.containers || []) {
      const rows = Math.floor(b.d / 6.5), levels = Math.round(b.h / 2.6);
      for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) for (let l = 0; l < levels; l++) if (R() < 0.85) cont.push({ x: b.x + (c - 0.5) * 12.4, z: b.z - b.d / 2 + (r + 0.5) * 6.5, y: b.y + l * 2.6 });
    }
    const ccol = ['#c0392b', '#2e86c1', '#27ae60', '#f39c12', '#7f8c8d', '#8e44ad', '#d35400'];
    inst(house.body, new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.3 }), cont, (b) => [b.x, b.y, b.z, 12.2, 2.6, 2.45, Math.PI / 2], () => new THREE.Color(ccol[Math.floor(R() * ccol.length)]), false);
    const crane = kinds.crane || [];
    const cm = new THREE.MeshStandardMaterial({ color: '#e0a21f', roughness: 0.6 });
    inst(house.body, cm, crane, (b) => [b.x, b.y, b.z, 2, b.h, 2, 0]);
    inst(house.body, cm, crane, (b) => [b.x + 10, b.y + b.h - 3, b.z, 50, 3, 2.5, 0]);
    inst(house.body, cm, crane, (b) => [b.x - 6, b.y, b.z, 2, b.h * 0.8, 2, 0]);
    // landmarks
    for (const b of [...(kinds.lighthouse || []), ...(kinds.dam || []), ...(kinds.observatory || []), ...(kinds.castle || []), ...(kinds.rig || []), ...(kinds.wreck || [])]) g.add(this.landmark(b));
    // wind turbines with turning rotors
    this.rotors = [];
    for (const b of kinds.windturbine || []) {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, b.h, 10).translate(0, b.h / 2, 0), new THREE.MeshStandardMaterial({ color: '#f1f3f5', roughness: 0.6 }));
      tw.position.set(b.x, b.y, b.z); tw.castShadow = this.Q.shadows;
      g.add(tw);
      const rotor = new THREE.Group();
      rotor.position.set(b.x, b.y + b.h, b.z + 2.5);
      for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 34, 0.4).translate(0, 17, 0), tw.material); bl.rotation.z = (i / 3) * Math.PI * 2; rotor.add(bl); }
      rotor.rotation.z = b.blade;
      g.add(rotor);
      this.rotors.push(rotor);
    }
    this.buildingGroup = g;
  }

  windowTexture() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#3a4552';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) x.fillRect(4 + i * 16, 4 + j * 16, 8, 9);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  landmark(b) {
    const g = new THREE.Group();
    g.position.set(b.x, b.y, b.z);
    g.rotation.y = b.rot || 0;
    const M = (c, r = 0.7, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = this.Q.shadows; m.receiveShadow = this.Q.shadows; g.add(m); return m; };
    if (b.kind === 'lighthouse') {
      for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(3.2 - i * 0.35, 3.6 - i * 0.35, 8, 14), M(i % 2 ? '#e43d30' : '#f4f4f4'), 0, 4 + i * 8, 0);
      const lamp = add(new THREE.CylinderGeometry(2, 2, 3, 12), new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffd36a', emissiveIntensity: 0.6 }), 0, 33.5, 0);
      this.beacon = lamp;
    } else if (b.kind === 'dam') {
      add(new THREE.BoxGeometry(b.w, b.h, 14), M('#b9b4aa', 0.9), 0, b.h / 2, 0);
    } else if (b.kind === 'observatory') {
      add(new THREE.CylinderGeometry(11, 12, 10, 20), M('#e8e8e8'), 0, 5, 0);
      add(new THREE.SphereGeometry(11, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#cfd6dd', 0.3, 0.7), 0, 10, 0);
    } else if (b.kind === 'castle') {
      add(new THREE.BoxGeometry(b.w, 10, 3), M('#8f8678', 0.95), 0, 5, -b.d / 2);
      add(new THREE.BoxGeometry(3, 8, b.d), M('#8f8678', 0.95), -b.w / 2, 4, 0);
      add(new THREE.CylinderGeometry(6, 6.5, 22, 12), M('#857c6e', 0.95), b.w / 2 - 6, 11, -b.d / 2 + 6);
    } else if (b.kind === 'rig') {
      for (const [x, z] of [[-22, -22], [22, -22], [-22, 22], [22, 22]]) add(new THREE.CylinderGeometry(2, 2.4, 40, 10), M('#e0a21f'), x, 10, z);
      add(new THREE.BoxGeometry(60, 6, 60), M('#5a6470', 0.6, 0.5), 0, 30, 0);
      add(new THREE.BoxGeometry(6, 40, 6), M('#c0392b'), 15, 53, 10);
      add(new THREE.CylinderGeometry(12, 12, 1, 16), M('#3a3f45'), -15, 33.5, -15);
    } else if (b.kind === 'wreck') {
      add(new THREE.BoxGeometry(b.w, 12, b.d), M('#5d3b2a', 0.9, 0.3), 0, 3, 0).rotation.z = 0.25;
      add(new THREE.BoxGeometry(14, 10, 20), M('#e8e2d6'), 0, 12, b.d / 2 - 18).rotation.z = 0.25;
    }
    return g;
  }

  // ---------- trees ----------
  buildTrees() {
    const trunk = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 5).translate(0, 1.2, 0);
    const conifer = mergeGeometries([trunk.clone().toNonIndexed(), new THREE.ConeGeometry(1.5, 5.5, 7).translate(0, 4.3, 0).toNonIndexed(), new THREE.ConeGeometry(1.15, 4.2, 7).translate(0, 6.6, 0).toNonIndexed()]);
    const broad = mergeGeometries([trunk.clone().toNonIndexed(), new THREE.IcosahedronGeometry(2.1, 0).scale(1, 1.1, 1).translate(0, 4.3, 0).toNonIndexed()]);
    // colour per vertex: trunk brown, crown green
    const paintGeo = (geo) => {
      const p = geo.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const tr = p.getY(i) < 2.25; c.set(tr ? [0.09, 0.04, 0.02] : [1, 1, 1], i * 3); }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return geo;
    };
    this.treeGeo = [paintGeo(conifer), paintGeo(broad)];
    this.treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    this.treeGroup = new THREE.Group();
    this.scene.add(this.treeGroup);
  }

  treeChunk(ci, cj) {
    const size = TREE_TILE;
    const x0 = -HALF + ci * size, z0 = -HALF + cj * size;
    const i0 = Math.floor((x0 + HALF) / TREE_CELL), j0 = Math.floor((z0 + HALF) / TREE_CELL);
    const n = Math.ceil(size / TREE_CELL);
    const lists = [[], []];
    for (let j = j0; j < j0 + n; j++) for (let i = i0; i < i0 + n; i++) { const t = treeInCell(i, j, this.T); if (t) lists[t.conifer ? 0 : 1].push(t); }
    const grp = new THREE.Group();
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
    lists.forEach((arr, k) => {
      if (!arr.length) return;
      const m = new THREE.InstancedMesh(this.treeGeo[k], this.treeMat, arr.length);
      arr.forEach((t, i) => {
        const s = t.h / (k ? 7 : 9);
        Q.setFromAxisAngle(up, (t.x * 13.7) % 6.28);
        P.set(t.x, t.y - 0.3, t.z); S.set(s * (0.9 + (t.z % 1) * 0.2), s, s * (0.9 + (t.x % 1) * 0.2));
        m.setMatrixAt(i, M.compose(P, Q, S));
        const v = Math.abs(Math.sin(t.x * 0.37 + t.z * 0.11));
        C.setRGB(k ? 0.24 + v * 0.12 : 0.14 + v * 0.06, k ? 0.42 + v * 0.1 : 0.3 + v * 0.08, k ? 0.16 : 0.15, THREE.SRGBColorSpace);
        m.setColorAt(i, C);
      });
      m.computeBoundingSphere();
      m.receiveShadow = false; m.castShadow = false;
      grp.add(m);
    });
    return grp;
  }

  updateTrees(cam) {
    const size = TREE_TILE, R = this.Q.treeDist, nT = Math.ceil(WORLD / TREE_TILE) - 1;
    const ci0 = Math.floor((cam.x - R + HALF) / size), ci1 = Math.floor((cam.x + R + HALF) / size);
    const cj0 = Math.floor((cam.z - R + HALF) / size), cj1 = Math.floor((cam.z + R + HALF) / size);
    const want = new Set();
    for (let j = Math.max(0, cj0); j <= Math.min(nT, cj1); j++) for (let i = Math.max(0, ci0); i <= Math.min(nT, ci1); i++) {
      const cx = -HALF + (i + 0.5) * size, cz = -HALF + (j + 0.5) * size;
      if (Math.hypot(cx - cam.x, cz - cam.z) < R + size * 0.5) want.add(i * 100 + j);
    }
    for (const [k, g] of this.treeChunks) if (!want.has(k)) { this.treeGroup.remove(g); for (const m of g.children) m.dispose(); this.treeChunks.delete(k); }
    const missing = [...want].filter((k) => !this.treeChunks.has(k)).sort((a, b) => {
      const da = Math.hypot(-HALF + (Math.floor(a / 100) + 0.5) * size - cam.x, -HALF + ((a % 100) + 0.5) * size - cam.z);
      const db = Math.hypot(-HALF + (Math.floor(b / 100) + 0.5) * size - cam.x, -HALF + ((b % 100) + 0.5) * size - cam.z);
      return da - db;
    });
    // a few tiles per frame keep the frame time smooth
    const t0 = performance.now();
    for (const k of missing) {
      if (performance.now() - t0 > 5) break;
      const g = this.treeChunk(Math.floor(k / 100), k % 100);
      this.treeChunks.set(k, g);
      this.treeGroup.add(g);
    }
    return missing.length;
  }

  // ---------- clouds ----------
  buildClouds() {
    const S = 128, c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
    const tex = new THREE.CanvasTexture(c);
    const max = Math.round(900 * this.Q.clouds);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.cloudOff = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    geo.setAttribute('offset', this.cloudOff);
    geo.instanceCount = 0;
    this.cloudMax = max;
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: { map: { value: tex }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: new THREE.Color('#ffffff') }, uShade: { value: new THREE.Color('#9fb0c8') }, uOpacity: { value: 0.9 }, ...THREE.UniformsLib.fog },
      vertexShader: `attribute vec4 offset; varying vec2 vUv; varying float vShade; varying float vFade; uniform vec3 uSun;
        #include <fog_pars_vertex>
        void main() { vUv = uv; vec3 c = offset.xyz; float s = offset.w;
          vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += position.xy * s;
          vShade = clamp(0.5 + position.y * 0.6 + uSun.y * 0.2, 0.0, 1.0);
          vFade = smoothstep(30.0, 260.0, -mv.z);
          gl_Position = projectionMatrix * mv; vec4 mvPosition = mv;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uLight; uniform vec3 uShade; uniform float uOpacity; varying vec2 vUv; varying float vShade; varying float vFade;
        #include <fog_pars_fragment>
        void main() { vec4 t = texture2D(map, vUv); float a = t.a * uOpacity * vFade; if (a < 0.01) discard;
          gl_FragColor = vec4(mix(uShade, uLight, vShade), a);
          #include <fog_fragment>
        }`,
    });
    this.clouds = new THREE.Mesh(geo, this.cloudMat);
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 3;
    this.scene.add(this.clouds);
    this.layoutClouds();
  }

  layoutClouds() {
    if (!this.cloudOff) return;
    const w = this.weather, r = rng(1234 + Math.round(w.clouds * 100));
    const arr = this.cloudOff.array;
    const clusters = Math.round(w.clouds * 70 * this.Q.clouds);
    let k = 0;
    const base = w.rain ? 700 : w.fog ? 400 : 1400;
    for (let c = 0; c < clusters && k < this.cloudMax; c++) {
      const cx = (r() - 0.5) * WORLD * 1.2, cz = (r() - 0.5) * WORLD * 1.2, cy = base + r() * 500;
      const size = 300 + r() * 600;
      const puffs = 8 + Math.floor(r() * 10);
      for (let p = 0; p < puffs && k < this.cloudMax; p++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * size;
        arr[k * 4] = cx + Math.cos(a) * d; arr[k * 4 + 1] = cy + (r() - 0.3) * size * 0.25; arr[k * 4 + 2] = cz + Math.sin(a) * d * 0.7;
        arr[k * 4 + 3] = 220 + r() * 320;
        k++;
      }
    }
    this.cloudOff.needsUpdate = true;
    this.clouds.geometry.instanceCount = k;
    this.cloudMat.uniforms.uOpacity.value = w.rain ? 0.95 : 0.8;
  }

  // ---------- rain ----------
  buildRain() {
    const n = 2500, pos = new Float32Array(n * 6), r = rng(9);
    for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 120, y = r() * 80, z = (r() - 0.5) * 120; pos.set([x, y, z, x, y - 1.6, z], i * 6); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b8c6d6', transparent: true, opacity: 0.45, fog: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  // ---------- mission markers ----------
  // kind: 'ring' (race gate), 'beacon' (light column), 'zone' (landing box), 'arrow'
  addMarker(kind, o) {
    let obj;
    if (kind === 'ring') {
      obj = new THREE.Mesh(new THREE.TorusGeometry(o.r || 22, 1.4, 10, 48), new THREE.MeshBasicMaterial({ color: o.color || '#ffd23a', transparent: true, opacity: 0.9, fog: false }));
      obj.position.set(o.x, o.y, o.z);
      obj.rotation.y = o.rot || 0;
    } else if (kind === 'beacon') {
      obj = new THREE.Group();
      const h = o.h || 900;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(o.r || 14, o.r || 14, h, 20, 1, true), new THREE.MeshBasicMaterial({ color: o.color || '#4cc3ff', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      col.position.y = h / 2;
      obj.add(col);
      const ring = new THREE.Mesh(new THREE.RingGeometry((o.r || 14) * 3, (o.r || 14) * 3.4, 48), new THREE.MeshBasicMaterial({ color: o.color || '#4cc3ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 2;
      obj.add(ring);
      obj.position.set(o.x, o.y, o.z);
    } else if (kind === 'zone') {
      obj = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.l), new THREE.MeshBasicMaterial({ color: o.color || '#ffd23a', transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10 }));
      obj.rotation.x = -Math.PI / 2;
      const h = new THREE.Group();
      h.add(obj);
      h.position.set(o.x, o.y + 0.1, o.z);
      h.rotation.y = o.rot || 0;
      obj = h;
    }
    obj.userData.kind = kind;
    this.scene.add(obj);
    this.markers.add(obj);
    return obj;
  }
  removeMarker(m) { if (!m) return; this.scene.remove(m); this.markers.delete(m); m.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  clearMarkers() { for (const m of [...this.markers]) this.removeMarker(m); }

  // ---------- per frame ----------
  update(dt, camera, focus) {
    this.t += dt;
    const cam = camera.position;
    this.lodT -= dt;
    if (this.lodT <= 0) { this.lodT = 0.25; this.updateLod(cam); this.updateTrees(cam); }
    // sky follows the camera
    this.sky.position.copy(cam);
    this.stars.position.copy(cam);
    // sun shadows follow the aircraft
    const f = focus || cam;
    this.sun.position.set(f.x + this.sunDir.x * 200, f.y + this.sunDir.y * 200, f.z + this.sunDir.z * 200);
    this.sun.target.position.set(f.x, f.y, f.z);
    // fog distance from weather
    const vis = this.weather.vis;
    this.fog.near = Math.min(vis * 0.12, 1500);
    this.fog.far = vis;
    camera.far = Math.max(2500, Math.min(30000, vis * 1.3));
    camera.updateProjectionMatrix();
    // water moves
    this.water.position.x = Math.round(cam.x / 100) * 100; this.water.position.z = Math.round(cam.z / 100) * 100;
    if (this.waterTex) { this.waterTex.offset.x = (this.t * 0.004 + this.water.position.x / 60000 * 900) % 1; this.waterTex.offset.y = (this.t * 0.003 - this.water.position.z / 60000 * 900) % 1; }
    // rain streaks around the camera
    if (this.rain.visible) {
      this.rain.position.set(cam.x, cam.y - 40, cam.z);
      const p = this.rain.geometry.attributes.position.array;
      const fall = dt * 22;
      for (let i = 0; i < p.length; i += 6) { p[i + 1] -= fall; p[i + 4] -= fall; if (p[i + 1] < 0) { p[i + 1] += 80; p[i + 4] += 80; } }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    for (const r of this.rotors || []) r.rotation.z += dt * 1.4;
    if (this.beacon) this.beacon.material.emissiveIntensity = 0.3 + (1 - this.day) * 2.5 * (0.5 + 0.5 * Math.sin(this.t * 3));
    for (const m of this.markers) {
      if (m.userData.kind === 'ring') m.material.opacity = 0.65 + 0.3 * Math.sin(this.t * 4);
      if (m.userData.kind === 'beacon') m.children[1].rotation.z += dt * 0.5;
    }
    // environment map for reflections after time changes
    this.envT += dt;
    if (this.envT > 99 - 1) { this.envT = 0; this.updateEnv(); }
  }

  windsocks(wind) {
    if (!this.socks) return;
    const a = Math.atan2(wind.x, wind.z), s = clamp(Math.hypot(wind.x, wind.z) / 10, 0.15, 1);
    for (const k of this.socks) { k.rotation.y = a; k.rotation.x = (1 - s) * 1.1; }
  }

  dispose() {
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLineSegments) { o.geometry?.dispose(); const m = o.material; if (Array.isArray(m)) m.forEach((x) => x.dispose()); else m?.dispose(); } });
    for (const c of this.chunks) for (const m of c.meshes) m?.geometry.dispose();
    this.envRT?.dispose();
    this.pmrem.dispose();
  }
}

export { N };
