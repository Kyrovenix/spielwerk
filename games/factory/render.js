// Factory Tycoon rendering: landscape, sky and light over the day, the factory itself
// (instanced per building type), belts with moving items, power wires, status icons and
// smoke. Reads the simulation, never changes it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAP, PLOT, PLOTS, ITEMS, BUILDING, BUILDINGS, DEPOSITS, DEPOSIT_KEYS, DX, DZ } from './data.js';
import { makeMaterials, buildingModel, animMatrix, beltGeometries, beltLocal, beltTexture, itemGeometry, BELT_Y, MAT_KINDS, disposeModels } from './models.js';
import { rng } from './sim.js';

const H = MAP / 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- noise for the landscape ----------
function hash2(x, z, s) { let h = (x * 374761393 + z * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, s = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, z, oct, s = 0) { let f = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { f += vnoise(x, z, s + i * 17) * a; n += a; x *= 2.03; z *= 2.03; a *= 0.5; } return f / n; }
function ridge(x, z, oct, s = 0) { let f = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(vnoise(x, z, s + i * 31) * 2 - 1); f += v * v * a; n += a; x *= 2.1; z *= 2.1; a *= 0.5; } return f / n; }

// height of the land around the factory (the map itself is flat at y 0)
export function terrainHeight(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - (H + 2);
  if (d < 0) return -0.06;
  const hills = fbm(x / 38, z / 38, 4, 3) * 14 * smooth(0, 26, d);
  const mount = Math.pow(ridge(x / 160, z / 160, 5, 11), 1.6) * 210 * smooth(30, 260, d);
  const valley = 1 - 0.55 * smooth(0.55, 0.9, fbm(x / 300, z / 300, 2, 5));
  return hills + mount * valley - 0.06;
}

// ---------- sky ----------
const SKY_VS = `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }`;
const SKY_FS = `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunCol; varying vec3 vDir;
void main() { vec3 d = normalize(vDir); float h = clamp(d.y, -0.2, 1.0);
  vec3 c = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 900.0) * 6.0 + pow(s, 18.0) * 0.35);
  gl_FragColor = vec4(c, 1.0); }`;

// keyframes over the sun height (-1 night .. 1 noon)
const SKY_KEYS = [
  { e: -0.35, top: '#08101f', hor: '#1c2a46', sun: '#8fa4e6', si: 0.75, hemiS: '#52669c', hemiG: '#232b3c', hi: 0.85, exp: 0.95 },
  { e: -0.05, top: '#1b2850', hor: '#ce7a5c', sun: '#ff9a66', si: 0.7, hemiS: '#6c7aa6', hemiG: '#3a3326', hi: 0.55, exp: 1.0 },
  { e: 0.12, top: '#3d69b0', hor: '#ffc595', sun: '#ffc189', si: 1.9, hemiS: '#a9c1e8', hemiG: '#5a5236', hi: 0.75, exp: 1.0 },
  { e: 0.4, top: '#3f85d6', hor: '#c7def2', sun: '#fff1da', si: 2.8, hemiS: '#c3d9ff', hemiG: '#55603c', hi: 0.85, exp: 1.0 },
  { e: 1.0, top: '#3a7fd4', hor: '#d2e5f5', sun: '#fff6e8', si: 3.1, hemiS: '#cfe0ff', hemiG: '#5a663f', hi: 0.9, exp: 1.0 },
];
const _ca = new THREE.Color(), _cb = new THREE.Color();
function skyAt(e, out) {
  let i = 0;
  while (i < SKY_KEYS.length - 2 && e > SKY_KEYS[i + 1].e) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1], t = clamp((e - a.e) / (b.e - a.e), 0, 1);
  for (const k of ['top', 'hor', 'sun', 'hemiS', 'hemiG']) out[k].copy(_ca.set(a[k])).lerp(_cb.set(b[k]), t);
  out.si = lerp(a.si, b.si, t); out.hi = lerp(a.hi, b.hi, t);
  return out;
}

// ---------- status icons ----------
const ICON_VS = `attribute vec2 aSlot; varying vec2 vUv; uniform float uScale;
void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uScale; gl_Position = projectionMatrix * mv; vUv = vec2(aSlot.x + uv.x * 0.125, uv.y); }`;
const ICON_FS = `uniform sampler2D uTex; varying vec2 vUv; void main() { vec4 c = texture2D(uTex, vUv); if (c.a < 0.05) discard; gl_FragColor = c; }`;
export const STATUS_SLOT = { nopower: 0, nonet: 0, lowpower: 1, noinput: 2, blocked: 3, norecipe: 4, nodeposit: 5, nofuel: 6, beltbad: 7 };
function iconAtlas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  const disc = (i, col) => { g.fillStyle = 'rgba(12,18,28,0.85)'; g.beginPath(); g.arc(i * 64 + 32, 32, 28, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = col; g.stroke(); };
  const bolt = (i, col) => { g.fillStyle = col; g.beginPath(); const x = i * 64; g.moveTo(x + 36, 10); g.lineTo(x + 20, 36); g.lineTo(x + 31, 36); g.lineTo(x + 27, 54); g.lineTo(x + 44, 27); g.lineTo(x + 33, 27); g.closePath(); g.fill(); };
  disc(0, '#ff5a4a'); bolt(0, '#ff5a4a');
  disc(1, '#ffd23a'); bolt(1, '#ffd23a');
  disc(2, '#ffd23a'); g.fillStyle = '#ffd23a'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(128 + 20 + k * 12, 34, 4.5, 0, 7); g.fill(); }
  disc(3, '#ff9b3a'); g.fillStyle = '#ff9b3a'; g.fillRect(192 + 18, 28, 28, 8);
  disc(4, '#8ab0ff'); g.fillStyle = '#8ab0ff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 256 + 32, 34);
  disc(5, '#ff5a4a'); g.fillStyle = '#ff5a4a'; g.fillText('×', 320 + 32, 33);
  disc(6, '#ff9b3a'); g.fillStyle = '#ff9b3a'; g.beginPath(); g.moveTo(384 + 32, 12); g.quadraticCurveTo(384 + 50, 34, 384 + 32, 52); g.quadraticCurveTo(384 + 14, 34, 384 + 32, 12); g.fill();
  // belt into an output or with the wrong goods: red warning triangle
  g.fillStyle = '#ff5a4a'; g.beginPath(); g.moveTo(448 + 32, 6); g.lineTo(448 + 60, 56); g.lineTo(448 + 4, 56); g.closePath(); g.fill();
  g.fillStyle = '#ffffff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 448 + 32, 38);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- particles ----------
const P_VS = `attribute float aSize; attribute float aAlpha; attribute vec3 aCol; varying float vA; varying vec3 vC; uniform float uPx;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uPx / -mv.z; vA = aAlpha; vC = aCol; }`;
const P_FS = `varying float vA; varying vec3 vC; void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC, vA * (1.0 - r) * (1.0 - r)); }`;

// ---------- ground overlay: land, grid, power ----------
const OV_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const OV_FS = `uniform sampler2D uTex; uniform float uGrid; uniform float uPower; uniform float uLand; uniform vec2 uHover; uniform float uT; uniform float uNight; varying vec2 vUv;
float edge(vec2 f, float w) { vec2 d = min(f, 1.0 - f); return 1.0 - smoothstep(0.0, w, min(d.x, d.y)); }
void main() {
  vec2 t = vec2(vUv.x, 1.0 - vUv.y) * ${MAP.toFixed(1)};
  vec4 d = texture2D(uTex, (floor(t) + 0.5) / ${MAP.toFixed(1)});
  vec3 col = vec3(0.0); float a = 0.0;
  float owned = step(0.5, d.r), pw = step(0.5, d.g), buy = step(0.5, d.b);
  vec2 plot = floor(t / ${PLOT.toFixed(1)});
  float hov = step(distance(plot, uHover), 0.1);
  if (owned < 0.5) {
    float hatch = step(0.5, fract((t.x + t.y) * 0.25));
    col = vec3(0.04, 0.06, 0.1); a = 0.32 + hatch * 0.06;
    if (uLand > 0.5 && buy > 0.5) { col = mix(col, vec3(0.25, 0.9, 0.5), 0.55 + hov * 0.3); a = 0.28 + hov * 0.22 + 0.05 * sin(uT * 3.0); }
  } else if (uGrid > 0.0) {
    float g = edge(fract(t), 0.035);
    col = vec3(1.0); a = g * 0.13 * uGrid;
  }
  if (uPower > 0.0 && pw > 0.5 && owned > 0.5) { col = mix(col, vec3(0.3, 0.85, 1.0), 0.8); a = max(a, 0.16 * uPower); }
  float pb = edge(fract(t / ${PLOT.toFixed(1)}), 0.012);
  if (pb > 0.0) { col = mix(col, owned > 0.5 ? vec3(1.0, 0.85, 0.3) : vec3(0.9), pb); a = max(a, pb * (0.05 + uGrid * 0.12 + uLand * 0.45)); }
  if (a < 0.01) discard;
  gl_FragColor = vec4(col * (1.0 - uNight * 0.75), a * (1.0 - uNight * 0.35));
}`;

export const QUALITY = {
  low: { label: 'Niedrig', desc: 'Ohne Schatten, weniger Bäume, geringere Auflösung.', shadows: false, shadowSize: 0, pr: 0.8, maxPr: 1.25, trees: 0.4, bloom: false, itemShadows: false },
  medium: { label: 'Mittel', desc: 'Schatten und volle Landschaft.', shadows: true, shadowSize: 2048, pr: 1, maxPr: 1.5, trees: 1, bloom: false, itemShadows: false },
  high: { label: 'Hoch', desc: 'Schärfere Schatten, volle Auflösung, Leuchten in der Nacht (Bloom).', shadows: true, shadowSize: 4096, pr: 1, maxPr: 2, trees: 1.3, bloom: true, itemShadows: true },
};

export class World3D {
  constructor(renderer, Q) {
    this.renderer = renderer;
    this.Q = Q;
    this.scene = new THREE.Scene();
    this.disposables = [];
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    this.env = pm.fromScene(envScene, 0.04).texture;
    envScene.traverse?.((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    pm.dispose();
    this.mats = makeMaterials(this.env);
    this.mats.paint.envMapIntensity = 0.35;
    this.buildLights();
    this.buildSky();
    this.batches = new Map();
    this.ver = -1; this.treeVer = -1; this.coverVer = -1; this.ownVer = '';
    this.statusT = 0;
    this.time = 0;
    this._m = new THREE.Matrix4(); this._m2 = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._q = new THREE.Quaternion();
    this.night = 0;
    // with bloom the glowing parts are much brighter than lit surfaces, so only they shine
    this.glowScale = Q.bloom ? 7 : 1;
  }

  // ---------- lights and sky ----------
  buildLights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight('#cfe0ff', '#5a663f', 0.9);
    s.add(this.hemi);
    this.sunL = new THREE.DirectionalLight('#fff4e0', 2.8);
    this.sunL.castShadow = this.Q.shadows;
    if (this.Q.shadows) {
      this.sunL.shadow.mapSize.set(this.Q.shadowSize, this.Q.shadowSize);
      this.sunL.shadow.bias = -0.0004;
      this.sunL.shadow.normalBias = 0.03;
    }
    s.add(this.sunL, this.sunL.target);
    this.fog = new THREE.Fog('#c7def2', 160, 1100);
    s.fog = this.fog;
  }

  buildSky() {
    this.skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() } };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.sky = sky;
    this.scene.add(sky);
    // stars
    const R = rng(77), n = 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = R() * 2 - 1, a = R() * Math.PI * 2, y = Math.abs(u) * 0.95 + 0.05, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 1800, y * 1800, Math.sin(a) * r * 1800], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
    this.skyState = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), hemiS: new THREE.Color(), hemiG: new THREE.Color(), si: 1, hi: 1 };
  }

  setDay(phase, camTarget, camDist) {
    // phase 0 midnight, 0.25 sunrise, 0.5 noon
    const a = (phase - 0.25) * Math.PI * 2; // sun angle over the horizon
    const e = Math.sin(a);
    const dir = this._v.set(Math.cos(a) * 0.75, Math.max(e, -1), 0.45).normalize();
    const S = skyAt(e, this.skyState);
    this.skyU.uTop.value.copy(S.top);
    this.skyU.uHor.value.copy(S.hor);
    this.skyU.uSunDir.value.copy(dir);
    this.skyU.uSunCol.value.copy(S.sun).multiplyScalar(e > -0.08 ? 1 : 0.15);
    this.fog.color.copy(S.hor);
    this.hemi.color.copy(S.hemiS); this.hemi.groundColor.copy(S.hemiG); this.hemi.intensity = S.hi;
    this.night = clamp((0.1 - e) / 0.35, 0, 1);
    // reflections of the bright studio environment fade at night
    const day = 1 - this.night;
    this.mats.paint.envMapIntensity = 0.12 + 0.23 * day;
    this.mats.metal.envMapIntensity = 0.18 + 0.92 * day;
    this.mats.gloss.envMapIntensity = 0.25 + 1.15 * day;
    if (this.itemMat) this.itemMat.envMapIntensity = 0.2 + 0.6 * day;
    if (this.ovU) this.ovU.uNight.value = this.night;
    // the light follows the sun by day and the moon by night
    const ld = this._ld || (this._ld = new THREE.Vector3());
    if (e > -0.05) ld.copy(dir); else ld.set(-Math.cos(a) * 0.6, Math.max(0.35, -e), 0.5).normalize();
    this.sunL.color.copy(S.sun);
    this.sunL.intensity = S.si;
    const r = clamp(camDist * 1.1, 22, 90);
    this.sunL.position.copy(camTarget).addScaledVector(ld, 160);
    this.sunL.target.position.copy(camTarget);
    if (this.Q.shadows) {
      const c = this.sunL.shadow.camera;
      if (c.right !== r) { c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 20; c.far = 360; c.updateProjectionMatrix(); }
    }
    this.stars.material.opacity = this.night * 0.9;
    this.sunDir = dir;
    this.sunElev = e;
  }

  // ---------- land ----------
  buildLand(sim) {
    this.sim = sim;
    const s = this.scene;
    // outer landscape
    const size = 1400, seg = 220;
    const tg = new THREE.PlaneGeometry(size, size, seg, seg);
    tg.rotateX(-Math.PI / 2);
    const p = tg.attributes.position, col = new Float32Array(p.count * 3);
    const cG = new THREE.Color('#5f8c3b'), cG2 = new THREE.Color('#47702f'), cR = new THREE.Color('#7c7871'), cS = new THREE.Color('#f2f5f8'), cD = new THREE.Color('#6d6a52'), cc = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const h = terrainHeight(x, z);
      p.setY(i, h);
      const sl = Math.abs(terrainHeight(x + 2, z) - h) + Math.abs(terrainHeight(x, z + 2) - h);
      const n = fbm(x / 20, z / 20, 2, 9);
      cc.copy(cG).lerp(cG2, n);
      if (h > 30) cc.lerp(cD, smooth(30, 60, h));
      cc.lerp(cR, smooth(1.4, 3.2, sl) * smooth(4, 20, h));
      cc.lerp(cS, smooth(105 + n * 30, 140 + n * 30, h));
      col.set([cc.r, cc.g, cc.b], i * 3);
    }
    tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    terrain.receiveShadow = true;
    s.add(terrain);
    this.terrain = terrain;
    // the map: a painted ground texture
    this.groundTex = this.paintGround(sim);
    const gg = new THREE.PlaneGeometry(MAP, MAP);
    gg.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 0.93, metalness: 0 }));
    ground.receiveShadow = true;
    s.add(ground);
    this.ground = ground;
    // overlay
    this.ovData = new Uint8Array(MAP * MAP * 4);
    this.ovTex = new THREE.DataTexture(this.ovData, MAP, MAP, THREE.RGBAFormat);
    this.ovTex.magFilter = this.ovTex.minFilter = THREE.NearestFilter;
    this.ovU = { uTex: { value: this.ovTex }, uGrid: { value: 0 }, uPower: { value: 0 }, uLand: { value: 0 }, uHover: { value: new THREE.Vector2(-9, -9) }, uT: { value: 0 }, uNight: { value: 0 } };
    const og = new THREE.PlaneGeometry(MAP, MAP);
    og.rotateX(-Math.PI / 2);
    const ov = new THREE.Mesh(og, new THREE.ShaderMaterial({ uniforms: this.ovU, vertexShader: OV_VS, fragmentShader: OV_FS, transparent: true, depthWrite: false }));
    ov.position.y = 0.025;
    ov.renderOrder = 2;
    s.add(ov);
    this.overlay = ov;
    this.buildOuterTrees();
    this.buildDepositRocks();
    this.buildMapTrees();
    this.buildBelts();
    this.buildItems();
    this.buildMisc();
  }

  paintGround(sim) {
    const PX = 8, W = MAP * PX;
    const c = document.createElement('canvas');
    c.width = c.height = W;
    const g = c.getContext('2d');
    // base colour at a quarter of the resolution, scaled up smoothly, then fine speckles
    const LW = MAP * 2, low = document.createElement('canvas');
    low.width = low.height = LW;
    const lg = low.getContext('2d'), img = lg.createImageData(LW, LW), d = img.data;
    const base = new THREE.Color('#5d8b3a'), b2 = new THREE.Color('#6d9a42'), b3 = new THREE.Color('#4f7a33'), cc = new THREE.Color();
    for (let y = 0; y < LW; y++) for (let x = 0; x < LW; x++) {
      const n = fbm(x / 10, y / 10, 3, 1), m = vnoise(x * 1.3, y * 1.3, 4);
      cc.copy(base).lerp(b2, smooth(0.45, 0.7, n)).lerp(b3, smooth(0.5, 0.25, n) * 0.8);
      const k = 0.93 + m * 0.1, i = (y * LW + x) * 4;
      d[i] = Math.round(Math.pow(Math.min(1, cc.r * k), 1 / 2.2) * 255);
      d[i + 1] = Math.round(Math.pow(Math.min(1, cc.g * k), 1 / 2.2) * 255);
      d[i + 2] = Math.round(Math.pow(Math.min(1, cc.b * k), 1 / 2.2) * 255);
      d[i + 3] = 255;
    }
    lg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(low, 0, 0, W, W);
    const R0 = rng(sim.seed + 9);
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = R0() < 0.5 ? 'rgba(20,40,10,0.10)' : 'rgba(190,220,140,0.07)';
      g.fillRect(R0() * W, R0() * W, 1 + R0() * 2, 1 + R0() * 2);
    }
    // deposits as soft patches
    const R = rng(sim.seed + 5);
    for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
      const k = sim.dep[z * MAP + x];
      if (!k) continue;
      const kind = DEPOSIT_KEYS[k - 1];
      const dd = DEPOSITS[kind];
      const forest = kind === 'wald';
      g.fillStyle = forest ? 'rgba(52,82,38,0.55)' : kind === 'oel' ? 'rgba(30,30,36,0.62)' : kind === 'kohle' ? 'rgba(62,62,68,0.62)' : hexA(dd.color, kind === 'sand' ? 0.85 : 0.7);
      for (let j = 0; j < (forest ? 2 : 4); j++) {
        g.beginPath();
        g.arc((x + 0.5 + (R() - 0.5) * 0.7) * PX, (z + 0.5 + (R() - 0.5) * 0.7) * PX, PX * (0.45 + R() * 0.35), 0, 7);
        g.fill();
      }
      if (!forest && kind !== 'sand') {
        g.fillStyle = 'rgba(0,0,0,0.18)';
        for (let j = 0; j < 3; j++) g.fillRect((x + R()) * PX, (z + R()) * PX, 1.5, 1.5);
      }
    }
    // paved square around the Zentrale
    g.fillStyle = 'rgba(160,156,148,0.9)';
    g.fillRect((H - 3) * PX, (H - 3) * PX, 6 * PX, 6 * PX);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    this.disposables.push(t);
    return t;
  }

  treeGeos() {
    if (this._treeGeos) return this._treeGeos;
    const trunk = new THREE.CylinderGeometry(0.07, 0.11, 0.7, 6); trunk.translate(0, 0.35, 0);
    const parts = [];
    for (let i = 0; i < 3; i++) { const c = new THREE.ConeGeometry(0.55 - i * 0.13, 0.9, 7); c.translate(0, 0.75 + i * 0.45, 0); parts.push(c.toNonIndexed()); }
    const crown = new THREE.BufferGeometry();
    const merged = mergeTriangles(parts);
    crown.setAttribute('position', new THREE.BufferAttribute(merged, 3));
    crown.computeVertexNormals();
    const leaf = new THREE.IcosahedronGeometry(0.55, 0); leaf.translate(0, 1.05, 0);
    this._treeGeos = { trunk, crown, leaf };
    return this._treeGeos;
  }

  buildOuterTrees() {
    const { trunk, crown, leaf } = this.treeGeos();
    const R = rng(1234);
    const want = Math.round(4200 * this.Q.trees);
    const list = [];
    for (let i = 0; i < want * 3 && list.length < want; i++) {
      const x = (R() - 0.5) * 560, z = (R() - 0.5) * 560;
      const d = Math.max(Math.abs(x), Math.abs(z)) - H;
      if (d < 2.5) continue;
      const h = terrainHeight(x, z);
      if (h > 70) continue;
      const dens = fbm(x / 45, z / 45, 3, 21);
      if (dens < 0.47 && R() > 0.06) continue;
      const sl = Math.abs(terrainHeight(x + 1.5, z) - h) + Math.abs(terrainHeight(x, z + 1.5) - h);
      if (sl > 2.2) continue;
      list.push([x, h, z, 1.2 + R() * 1.6 * (1 - h / 140), R()]);
    }
    const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#5b3d26', roughness: 0.9 }), list.length);
    const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true }), list.length);
    const m = this._m, q = this._q.identity(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
    list.forEach(([x, y, z, s, r], i) => {
      m.compose(pos.set(x, y, z), q.setFromAxisAngle(this._v.set(0, 1, 0), r * 6), sc.set(s, s * (0.9 + r * 0.3), s));
      tm.setMatrixAt(i, m); cm.setMatrixAt(i, m);
      cm.setColorAt(i, col.setHSL(0.27 + r * 0.06, 0.45, 0.2 + r * 0.08));
    });
    tm.castShadow = false; cm.castShadow = false;
    tm.receiveShadow = cm.receiveShadow = true;
    this.scene.add(tm, cm);
    this.outerTrees = [tm, cm];
    // boulders on the slopes
    const rg = new THREE.DodecahedronGeometry(1, 0);
    const rocks = [];
    for (let i = 0; i < 900; i++) {
      const x = (R() - 0.5) * 700, z = (R() - 0.5) * 700;
      if (Math.max(Math.abs(x), Math.abs(z)) - H < 4) continue;
      const h = terrainHeight(x, z);
      rocks.push([x, h - 0.3, z, 0.4 + R() * 2.2 + h / 60, R()]);
    }
    const rm = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: '#8b8781', roughness: 0.95, flatShading: true }), rocks.length);
    rocks.forEach(([x, y, z, s, r], i) => { m.compose(pos.set(x, y, z), q.setFromEuler(new THREE.Euler(r * 3, r * 7, r * 2)), sc.set(s, s * 0.7, s * 1.1)); rm.setMatrixAt(i, m); });
    rm.receiveShadow = true;
    this.scene.add(rm);
    this.outerRocks = rm;
  }

  buildMapTrees() {
    const { trunk, crown, leaf } = this.treeGeos();
    if (!this.mapTrees) {
      const cap = MAP * MAP / 3 | 0;
      const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#5b3d26', roughness: 0.9 }), cap);
      const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true }), cap);
      const lm = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true }), cap);
      for (const x of [tm, cm, lm]) { x.castShadow = this.Q.shadows; x.receiveShadow = true; x.count = 0; this.scene.add(x); }
      this.mapTrees = { tm, cm, lm, cap };
    }
    const sim = this.sim;
    const { tm, cm, lm, cap } = this.mapTrees;
    const m = this._m, q = this._q, sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
    let n = 0, nl = 0;
    for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
      if (!sim.trees[z * MAP + x] || n >= cap) continue;
      const r = hash2(x, z, 3), r2 = hash2(x, z, 8);
      const s = 0.9 + r * 0.7;
      m.compose(pos.set(x - H + 0.5 + (r2 - 0.5) * 0.4, 0, z - H + 0.5 + (r - 0.5) * 0.4), q.setFromAxisAngle(this._v.set(0, 1, 0), r * 6.28), sc.set(s, s * (0.9 + r2 * 0.4), s));
      tm.setMatrixAt(n, m);
      if (r2 < 0.78) { cm.setMatrixAt(n - nl, m); cm.setColorAt(n - nl, col.setHSL(0.28 + r * 0.05, 0.42, 0.19 + r2 * 0.08)); }
      else { lm.setMatrixAt(nl, m); lm.setColorAt(nl, col.setHSL(0.2 + r * 0.08, 0.5, 0.3 + r2 * 0.06)); nl++; }
      n++;
    }
    tm.count = n; cm.count = n - nl; lm.count = nl;
    for (const x of [tm, cm, lm]) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
    this.treeVer = sim.treeVersion;
  }

  buildDepositRocks() {
    if (!this.depRocks) {
      const g = new THREE.DodecahedronGeometry(0.16, 0);
      const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0.1, flatShading: true }), MAP * MAP);
      m.castShadow = false; m.receiveShadow = true; m.count = 0;
      this.scene.add(m);
      this.depRocks = m;
    }
    const sim = this.sim, M = this.depRocks;
    const mm = this._m, q = this._q, sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
    let n = 0;
    for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
      const k = sim.dep[z * MAP + x];
      if (!k || sim.grid[z * MAP + x]) continue;
      const kind = DEPOSIT_KEYS[k - 1];
      if (kind === 'wald' || kind === 'sand') continue;
      const cnt = kind === 'oel' ? 1 : 2;
      for (let j = 0; j < cnt; j++) {
        const r = hash2(x, z, 11 + j), r2 = hash2(x, z, 23 + j);
        const s = kind === 'stein' ? 1.1 + r * 1.3 : 0.7 + r * 0.8;
        mm.compose(pos.set(x - H + 0.2 + r * 0.6, 0.02, z - H + 0.2 + r2 * 0.6), q.setFromEuler(new THREE.Euler(r * 4, r2 * 6, 0)), sc.set(s, s * 0.7, s));
        M.setMatrixAt(n, mm);
        col.set(kind === 'oel' ? '#1d1f24' : kind === 'kohle' ? '#2d2d33' : DEPOSITS[kind].color).multiplyScalar(0.85 + r2 * 0.35);
        M.setColorAt(n, col);
        n++;
      }
    }
    M.count = n;
    M.instanceMatrix.needsUpdate = true;
    if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }

  updateOverlay(force) {
    const sim = this.sim;
    const key = sim.plots.join('') + ':' + (sim.coverVersion || 0);
    if (!force && key === this.ownVer) return;
    this.ownVer = key;
    const d = this.ovData;
    for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
      const i = (z * MAP + x) * 4;
      const pz = (z / PLOT) | 0, px = (x / PLOT) | 0;
      d[i] = sim.plots[pz * PLOTS + px] ? 255 : 0;
      d[i + 1] = sim.cover[z * MAP + x] >= 0 ? 255 : 0;
      d[i + 2] = sim.plotBuyable(px, pz) ? 255 : 0;
      d[i + 3] = 255;
    }
    this.ovTex.needsUpdate = true;
  }

  // ---------- buildings ----------
  batch(type) {
    let b = this.batches.get(type);
    if (b) return b;
    const model = buildingModel(type);
    b = { type, model, cap: 0, parts: [], ents: [], emit: model.emit, height: 1 };
    const box = new THREE.Box3();
    for (const p of model.parts) for (const g of Object.values(p.geos)) { g.computeBoundingBox(); box.union(g.boundingBox); }
    b.height = box.max.y;
    this.batches.set(type, b);
    return b;
  }

  ensureCap(b, n) {
    if (n <= b.cap) return;
    const cap = Math.max(8, 1 << Math.ceil(Math.log2(n)));
    for (const p of b.parts) for (const m of p.meshes) { this.scene.remove(m); m.dispose(); }
    b.parts = b.model.parts.map((p) => ({
      anim: p.anim,
      meshes: MAT_KINDS.filter((k) => p.geos[k]).map((k) => {
        const m = new THREE.InstancedMesh(p.geos[k], this.mats[k], cap);
        m.count = 0;
        m.castShadow = k !== 'glow' && this.Q.shadows;
        m.receiveShadow = k !== 'glow';
        m.frustumCulled = false;
        m.userData.glow = k === 'glow';
        if (k === 'glow') { for (let i = 0; i < cap; i++) m.setColorAt(i, _ca.setScalar(1)); }
        this.scene.add(m);
        return m;
      }),
    }));
    b.cap = cap;
  }

  rebuildBuildings() {
    const sim = this.sim;
    const by = new Map();
    for (const e of sim.ents.values()) {
      if (e.def.kind === 'belt') continue;
      if (!by.has(e.type)) by.set(e.type, []);
      by.get(e.type).push(e);
    }
    for (const [type, b] of this.batches) if (!by.has(type)) { b.ents = []; for (const p of b.parts) for (const m of p.meshes) m.count = 0; }
    this.emitters = [];
    for (const [type, list] of by) {
      const b = this.batch(type);
      this.ensureCap(b, list.length);
      b.ents = list;
      b.base = b.base && b.base.length >= list.length * 16 ? b.base : new Float32Array(b.cap * 16);
      list.forEach((e, i) => {
        const m = this.entMatrix(e, this._m);
        m.toArray(b.base, i * 16);
        e._hidden = false;
        for (const em of b.emit) {
          const v = new THREE.Vector3(em[0], em[1], em[2]).applyMatrix4(m);
          this.emitters.push({ e, x: v.x, y: v.y, z: v.z, kind: em[3], t: Math.random() });
        }
      });
      for (const p of b.parts) for (const mesh of p.meshes) {
        mesh.count = list.length;
        if (!p.anim) { for (let i = 0; i < list.length; i++) for (let k = 0; k < 16; k++) mesh.instanceMatrix.array[i * 16 + k] = b.base[i * 16 + k]; mesh.instanceMatrix.needsUpdate = true; }
      }
    }
  }

  entMatrix(e, out) {
    const s = e.def.s;
    this._q.setFromAxisAngle(this._v.set(0, 1, 0), -e.r * Math.PI / 2);
    return out.compose(this._v.set(e.x + s / 2 - H, 0, e.z + s / 2 - H), this._q, _one);
  }

  updateBuildings(dt, speed) {
    const sim = this.sim, m = this._m, a = this._m2;
    const wind = sim.wind;
    for (const b of this.batches.values()) {
      const list = b.ents;
      if (!list.length) continue;
      // animation clocks
      for (const e of list) {
        const st = e.status;
        let on = st === 'ok' || st === 'lowpower' ? (st === 'lowpower' ? Math.max(0.25, e.sat) : 1) : 0;
        if (b.type === 'windrad') on = wind;
        if (b.type === 'zentrale') on = 1;
        if (e.def.kind === 'burner') on = e.load > 0.01 ? 0.4 + e.load * 0.6 : 0;
        e._on = on;
        e._ra = (e._ra || 0) + dt * speed * on;
        if (e.def.kind === 'arm') e._ph = e._ph == null ? e.phase : e._ph + (e.phase - e._ph) * Math.min(1, dt * 18);
      }
      for (const p of b.parts) {
        for (const mesh of p.meshes) {
          if (mesh.userData.glow) {
            const c = mesh.instanceColor.array;
            for (let i = 0; i < list.length; i++) {
              const e = list[i];
              let v = e._on > 0 ? 1 : 0.1;
              if (b.type === 'zentrale') v = 0.35 + this.night * 0.9;
              else if (b.type === 'akkuspeicher') v = 0.1 + 0.9 * (e.charge / e.def.cap);
              else if (b.type === 'windrad' || b.type === 'strommast') v = 0.3 + this.night * (0.5 + 0.5 * Math.sin(this.time * 3 + e.id));
              else if (b.type === 'verkauf' || b.type === 'lagerhaus') v = 0.4 + this.night * 0.7;
              c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v * (1 + this.night * 0.6) * this.glowScale;
            }
            mesh.instanceColor.needsUpdate = true;
          }
        }
        if (!p.anim) continue;
        const arr0 = p.meshes[0].instanceMatrix.array;
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          let extra = 0;
          if (p.anim.type === 'arm') extra = Math.PI * (e._ph || 0);
          else if (p.anim.type === 'solar') extra = this.sunElev > 0 ? -0.35 : -0.08;
          animMatrix(p.anim, e._ra, a, extra);
          m.fromArray(b.base, i * 16).multiply(a);
          m.toArray(arr0, i * 16);
        }
        for (let k = 1; k < p.meshes.length; k++) p.meshes[k].instanceMatrix.array.set(arr0.subarray(0, list.length * 16));
        for (const mesh of p.meshes) mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // ---------- belts ----------
  buildBelts() {
    const G = beltGeometries();
    this.beltGeo = G;
    this.beltTex = [beltTexture('#e0a83a'), beltTexture('#e2563f'), beltTexture('#3f92e0')];
    this.beltSurfMat = this.beltTex.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, metalness: 0.05 }));
    this.beltTint = [new THREE.Color('#ffd98a'), new THREE.Color('#ff9a86'), new THREE.Color('#9ccbff')];
    this.beltMeshes = { cap: 0, frame: [], surf: [] };
    this.beltCount = 0;
  }
  ensureBeltCap(n) {
    const B = this.beltMeshes;
    if (n <= B.cap && B.cap > 0) return;
    const cap = Math.max(64, 1 << Math.ceil(Math.log2(n)));
    for (const m of [...B.frame, ...B.surf.flat()]) { this.scene.remove(m); m.dispose(); }
    B.frame = this.beltGeo.frame.map((g) => { const m = new THREE.InstancedMesh(g.metal, this.mats.metal, cap); m.count = 0; m.castShadow = this.Q.shadows; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, _ca.setScalar(1)); this.scene.add(m); return m; });
    B.surf = this.beltSurfMat.map((mat) => this.beltGeo.surf.map((g) => { const m = new THREE.InstancedMesh(g, mat, cap); m.count = 0; m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); return m; }));
    B.cap = cap;
  }
  rebuildBelts() {
    const belts = this.sim.belts;
    this.ensureBeltCap(belts.length);
    const B = this.beltMeshes;
    const fc = [0, 0, 0], sc = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const m = this._m;
    for (const b of belts) {
      const c = b.curve, t = b.def.tier - 1;
      this._q.setFromAxisAngle(this._v.set(0, 1, 0), -b.dir * Math.PI / 2);
      m.compose(this._v.set(b.x - H + 0.5, 0, b.z - H + 0.5), this._q, _one);
      B.frame[c].setMatrixAt(fc[c], m);
      B.frame[c].setColorAt(fc[c], this.beltTint[t]);
      fc[c]++;
      B.surf[t][c].setMatrixAt(sc[t][c]++, m);
    }
    for (let c = 0; c < 3; c++) {
      B.frame[c].count = fc[c]; B.frame[c].instanceMatrix.needsUpdate = true; if (B.frame[c].instanceColor) B.frame[c].instanceColor.needsUpdate = true;
      for (let t = 0; t < 3; t++) { B.surf[t][c].count = sc[t][c]; B.surf[t][c].instanceMatrix.needsUpdate = true; }
    }
  }

  // ---------- items ----------
  buildItems() {
    this.itemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.25, envMap: this.env, envMapIntensity: 0.8 });
    this.shapes = [...new Set(ITEMS.map((i) => i.shape))];
    this.itemShape = ITEMS.map((i) => this.shapes.indexOf(i.shape));
    this.itemCol = ITEMS.map((i) => new THREE.Color(i.color));
    this.itemMeshes = this.shapes.map((s) => ({ shape: s, cap: 0, mesh: null }));
  }
  itemMesh(k, n) {
    const E = this.itemMeshes[k];
    if (n > E.cap) {
      const cap = Math.max(64, 1 << Math.ceil(Math.log2(n)));
      if (E.mesh) { this.scene.remove(E.mesh); E.mesh.dispose(); }
      E.mesh = new THREE.InstancedMesh(itemGeometry(E.shape), this.itemMat, cap);
      E.mesh.setColorAt(0, _ca.setScalar(1));
      E.mesh.castShadow = this.Q.itemShadows;
      E.mesh.frustumCulled = false;
      E.mesh.count = 0;
      this.scene.add(E.mesh);
      E.cap = cap;
    }
    return E.mesh;
  }

  updateItems(alpha) {
    const sim = this.sim;
    const counts = this._icount || (this._icount = new Int32Array(this.shapes.length));
    counts.fill(0);
    // first pass: how many of each shape
    for (const b of sim.belts) for (const it of b.items) counts[this.itemShape[it.t]]++;
    for (const e of sim.lists.splitter || []) if (e.buf) counts[this.itemShape[e.buf.t]]++;
    for (const e of sim.lists.merger || []) if (e.buf) counts[this.itemShape[e.buf.t]]++;
    for (const e of sim.lists.sorter || []) if (e.buf) counts[this.itemShape[e.buf.t]]++;
    for (const e of sim.lists.arm || []) if (e.held) counts[this.itemShape[e.held.t]]++;
    const meshes = this.shapes.map((_, k) => (counts[k] ? this.itemMesh(k, counts[k]) : this.itemMeshes[k].mesh));
    const arrs = meshes.map((m) => m && m.instanceMatrix.array);
    const cols = meshes.map((m) => m && m.instanceColor.array);
    counts.fill(0);
    const loc = this._loc || (this._loc = { x: 0, z: 0, a: 0 });
    const put = (t, x, y, z, yaw) => {
      const k = this.itemShape[t], i = counts[k]++;
      const A = arrs[k], o = i * 16, c = Math.cos(yaw), s = Math.sin(yaw);
      A[o] = c; A[o + 1] = 0; A[o + 2] = -s; A[o + 3] = 0;
      A[o + 4] = 0; A[o + 5] = 1; A[o + 6] = 0; A[o + 7] = 0;
      A[o + 8] = s; A[o + 9] = 0; A[o + 10] = c; A[o + 11] = 0;
      A[o + 12] = x; A[o + 13] = y; A[o + 14] = z; A[o + 15] = 1;
      const col = this.itemCol[t], C2 = cols[k];
      C2[i * 3] = col.r; C2[i * 3 + 1] = col.g; C2[i * 3 + 2] = col.b;
    };
    for (const b of sim.belts) {
      if (!b.items.length) continue;
      const yaw = -b.dir * Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw);
      const cx = b.x - H + 0.5, cz = b.z - H + 0.5;
      for (const it of b.items) {
        const p = it.pp + (it.p - it.pp) * alpha;
        beltLocal(b.curve, p, loc);
        // rotate the local offset by the belt's heading
        const wx = cx + loc.x * c + loc.z * s, wz = cz - loc.x * s + loc.z * c;
        put(it.t, wx, BELT_Y, wz, yaw + loc.a + (it.t * 0.7) % 0.6);
      }
    }
    for (const kind of ['splitter', 'merger', 'sorter']) for (const e of sim.lists[kind] || []) if (e.buf) put(e.buf.t, e.x - H + 0.5, 0.4, e.z - H + 0.5, 0);
    for (const e of sim.lists.arm || []) {
      if (!e.held) continue;
      const yaw = -e.r * Math.PI / 2 + Math.PI * (e._ph ?? e.phase);
      put(e.held.t, e.x - H + 0.5 + Math.sin(yaw) * 0.5, 0.36, e.z - H + 0.5 + Math.cos(yaw) * 0.5, yaw);
    }
    meshes.forEach((m, k) => { if (!m) return; m.count = counts[k]; m.visible = counts[k] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
  }

  // ---------- wires, icons, smoke, helpers ----------
  buildMisc() {
    this.wireGeo = new THREE.BufferGeometry();
    this.wires = new THREE.LineSegments(this.wireGeo, new THREE.LineBasicMaterial({ color: '#2a2d33', transparent: true, opacity: 0.85 }));
    this.wires.frustumCulled = false;
    this.scene.add(this.wires);
    // status icons
    this.iconTex = iconAtlas();
    const ig = new THREE.PlaneGeometry(1, 1);
    this.iconSlot = new THREE.InstancedBufferAttribute(new Float32Array(4096 * 2), 2);
    ig.setAttribute('aSlot', this.iconSlot);
    this.icons = new THREE.InstancedMesh(ig, new THREE.ShaderMaterial({ uniforms: { uTex: { value: this.iconTex }, uScale: { value: 0.62 } }, vertexShader: ICON_VS, fragmentShader: ICON_FS, transparent: true, depthTest: true, depthWrite: false }), 4096);
    this.icons.count = 0;
    this.icons.frustumCulled = false;
    this.icons.renderOrder = 5;
    this.scene.add(this.icons);
    // smoke and steam
    const N = 900;
    this.pN = N;
    const pg = new THREE.BufferGeometry();
    this.pPos = new Float32Array(N * 3); this.pSize = new Float32Array(N); this.pAlpha = new Float32Array(N); this.pCol = new Float32Array(N * 3);
    this.pVel = new Float32Array(N * 3); this.pLife = new Float32Array(N); this.pMax = new Float32Array(N); this.pKind = new Uint8Array(N);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1));
    pg.setAttribute('aAlpha', new THREE.BufferAttribute(this.pAlpha, 1));
    pg.setAttribute('aCol', new THREE.BufferAttribute(this.pCol, 3));
    this.pU = { uPx: { value: 600 } };
    this.particles = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: this.pU, vertexShader: P_VS, fragmentShader: P_FS, transparent: true, depthWrite: false }));
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 4;
    this.scene.add(this.particles);
    this.pNext = 0;
    this.emitters = [];
    // hover and selection
    this.hoverQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.22, depthWrite: false }));
    this.hoverQuad.position.y = 0.04; this.hoverQuad.visible = false; this.hoverQuad.renderOrder = 3;
    this.scene.add(this.hoverQuad);
    this.selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), new THREE.LineBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.95, depthTest: false }));
    this.selBox.visible = false; this.selBox.renderOrder = 6;
    this.scene.add(this.selBox);
    this.rect = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff5a4a', transparent: true, opacity: 0.25, depthWrite: false }));
    this.rect.position.y = 0.05; this.rect.visible = false; this.rect.renderOrder = 3;
    this.scene.add(this.rect);
    this.areaLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5)]), new THREE.LineBasicMaterial({ color: '#5ad8ff', transparent: true, opacity: 0.9, depthTest: false }));
    this.areaLine.visible = false; this.areaLine.renderOrder = 6; this.areaLine.position.y = 0.06;
    this.scene.add(this.areaLine);
    // arrows for inputs (green, pointing in) and outputs (yellow, pointing out)
    const ar = new THREE.Shape();
    ar.moveTo(-0.13, -0.18); ar.lineTo(0.13, -0.18); ar.lineTo(0.13, 0.02); ar.lineTo(0.27, 0.02); ar.lineTo(0, 0.32); ar.lineTo(-0.27, 0.02); ar.lineTo(-0.13, 0.02); ar.closePath();
    this.portGeo = new THREE.ShapeGeometry(ar).rotateX(-Math.PI / 2);
    this.portCap = 0;
    this.ports = null;
  }

  // list: [{ x, z, dir, out }] in tiles; dir = direction an item travels there
  setPorts(list) {
    if (list.length > this.portCap) {
      if (this.ports) { this.scene.remove(this.ports); this.ports.dispose(); }
      this.portCap = Math.max(64, 1 << Math.ceil(Math.log2(list.length)));
      this.ports = new THREE.InstancedMesh(this.portGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }), this.portCap);
      this.ports.renderOrder = 7; this.ports.frustumCulled = false;
      this.ports.setColorAt(0, _ca.setScalar(1));
      this.scene.add(this.ports);
    }
    if (!this.ports) return;
    const m = this._m, q = this._q, v = this._v, sc = new THREE.Vector3();
    const cin = new THREE.Color('#3fd18b'), cout = new THREE.Color('#ffd23a'), cbad = new THREE.Color('#ff5a4a');
    list.forEach((p, i) => {
      q.setFromAxisAngle(v.set(0, 1, 0), -p.dir * Math.PI / 2);
      const k = p.out ? 1.15 : 0.85;
      // inputs sit on the outer half of the cell, outputs right at the building
      const off = p.out ? -0.12 : 0.12;
      m.compose(v.set(p.x - H + 0.5 + DX[p.dir] * off, 0.32, p.z - H + 0.5 + DZ[p.dir] * off), q, sc.set(k, 1, k));
      this.ports.setMatrixAt(i, m);
      this.ports.setColorAt(i, p.bad ? cbad : p.out ? cout : cin);
    });
    this.ports.count = list.length;
    this.ports.instanceMatrix.needsUpdate = true;
    this.ports.instanceColor.needsUpdate = true;
  }

  rebuildWires() {
    const sim = this.sim, pts = [];
    const top = (e) => {
      const s = e.def.s, x = e.x + s / 2 - H, z = e.z + s / 2 - H;
      if (e.type === 'strommast') return [x, 2.95, z];
      return [x + (s / 2 - 0.25), e.type === 'windrad' ? 0.6 : 1.0, z + (s / 2 - 0.25)];
    };
    for (const [a, b] of sim.wires || []) {
      const A = sim.ents.get(a), B = sim.ents.get(b);
      if (!A || !B) continue;
      const p = top(A), q = top(B);
      const len = Math.hypot(p[0] - q[0], p[2] - q[2]);
      const sag = 0.05 * len, N = 8;
      for (let i = 0; i < N; i++) {
        for (const t of [i / N, (i + 1) / N]) pts.push(lerp(p[0], q[0], t), lerp(p[1], q[1], t) - Math.sin(t * Math.PI) * sag, lerp(p[2], q[2], t));
      }
    }
    this.wireGeo.dispose();
    this.wireGeo = new THREE.BufferGeometry();
    this.wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.wires.geometry = this.wireGeo;
    this.coverVer = sim.coverVersion;
  }

  updateIcons(dt) {
    this.statusT -= dt;
    if (this.statusT > 0) return;
    this.statusT = 0.25;
    const sim = this.sim, m = this._m;
    let n = 0;
    for (const b of sim.belts) {
      const w = b.bad || (b.why && b.why !== 'full' ? b.why : null);
      if (!w || n >= 4096) continue;
      m.makeTranslation(b.x - H + 0.5 + DX[b.dir] * 0.3, 0.9, b.z - H + 0.5 + DZ[b.dir] * 0.3);
      this.icons.setMatrixAt(n, m);
      this.iconSlot.setX(n, 7 * 0.125);
      n++;
    }
    for (const e of sim.ents.values()) {
      let st = e.status;
      if (e.def.kind === 'belt' || e.def.kind === 'hq' || e.def.kind === 'storage') continue;
      // waiting is normal for a short while; only a lasting stop shows an icon
      if (st === 'noinput' || st === 'blocked') { e._waitT = (e._waitT || 0) + 0.25; if (e._waitT < 6) st = null; if (st === 'noinput' && e.def.kind === 'arm') st = null; }
      else e._waitT = 0;
      if (st === 'idle' || st === 'ok') st = null;
      const slot = st ? STATUS_SLOT[st] : undefined;
      if (slot === undefined || n >= 4096) continue;
      const b = this.batches.get(e.type);
      const h = (b ? b.height : 1) + 0.55;
      m.makeTranslation(e.x + e.def.s / 2 - H, h, e.z + e.def.s / 2 - H);
      this.icons.setMatrixAt(n, m);
      this.iconSlot.setX(n, slot * 0.125);
      n++;
    }
    this.icons.count = n;
    this.icons.instanceMatrix.needsUpdate = true;
    this.iconSlot.needsUpdate = true;
  }

  updateParticles(dt, speed) {
    const N = this.pN, P = this.pPos, V = this.pVel, L = this.pLife, M = this.pMax, A = this.pAlpha, S = this.pSize, Cc = this.pCol, K = this.pKind;
    // emit
    if (speed > 0) for (const em of this.emitters) {
      const on = em.e._on || 0;
      if (on <= 0) continue;
      em.t -= dt * speed * on * (em.kind === 'steam' ? 3.5 : 2.4);
      while (em.t <= 0) {
        em.t += 1;
        const i = this.pNext; this.pNext = (this.pNext + 1) % N;
        P[i * 3] = em.x + (Math.random() - 0.5) * 0.15; P[i * 3 + 1] = em.y; P[i * 3 + 2] = em.z + (Math.random() - 0.5) * 0.15;
        V[i * 3] = 0.25 + (Math.random() - 0.5) * 0.3; V[i * 3 + 1] = 0.9 + Math.random() * 0.5; V[i * 3 + 2] = 0.1 + (Math.random() - 0.5) * 0.3;
        L[i] = 0; M[i] = em.kind === 'steam' ? 3.2 : 4.2; K[i] = em.kind === 'steam' ? 1 : 0;
      }
    }
    for (let i = 0; i < N; i++) {
      if (M[i] <= 0) { A[i] = 0; continue; }
      L[i] += dt;
      const f = L[i] / M[i];
      if (f >= 1) { M[i] = 0; A[i] = 0; continue; }
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      V[i * 3 + 1] *= 1 - dt * 0.25;
      const steam = K[i] === 1;
      S[i] = (steam ? 0.9 : 0.55) + f * (steam ? 2.6 : 1.9);
      A[i] = (steam ? 0.55 : 0.42) * Math.min(1, f * 6) * (1 - f);
      const g = steam ? 0.92 - this.night * 0.5 : 0.34 + f * 0.2 - this.night * 0.15;
      Cc[i * 3] = g; Cc[i * 3 + 1] = g; Cc[i * 3 + 2] = g + (steam ? 0.04 : 0);
    }
    const g = this.particles.geometry.attributes;
    g.position.needsUpdate = true; g.aSize.needsUpdate = true; g.aAlpha.needsUpdate = true; g.aCol.needsUpdate = true;
  }

  // ---------- per frame ----------
  update(dt, alpha, speed, cam) {
    const sim = this.sim;
    this.time += dt;
    if (sim.version !== this.ver) {
      this.ver = sim.version;
      this.rebuildBuildings();
      this.rebuildBelts();
      this.buildDepositRocks();
    }
    if (sim.treeVersion !== this.treeVer) this.buildMapTrees();
    if (sim.coverVersion !== this.coverVer) this.rebuildWires();
    this.updateOverlay();
    // belt surfaces move with the belts (paused with the game)
    for (let t = 0; t < 3; t++) {
      const sp = BUILDING['band' + (t + 1)].speed;
      this.beltTex[t].offset.y = (this.beltTex[t].offset.y - dt * speed * sp * 2) % 1;
    }
    this.updateBuildings(dt, speed);
    this.updateItems(alpha);
    this.updateIcons(dt);
    this.updateParticles(dt, speed);
    this.ovU.uT.value = this.time;
    this.pU.uPx.value = this.renderer.domElement.height * 0.9;
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { m.map?.dispose(); m.dispose(); } }
      if (o.isInstancedMesh) o.dispose();
    });
    for (const t of this.disposables) t.dispose();
    for (const t of this.beltTex || []) t.dispose();
    this.iconTex?.dispose();
    this.ovTex?.dispose();
    this.env?.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    disposeModels();
  }
}

const _one = new THREE.Vector3(1, 1, 1);

function hexA(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}
function mergeTriangles(geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.array.length;
  const out = new Float32Array(n);
  let o = 0;
  for (const g of geos) { out.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g.dispose(); }
  return out;
}

// ---------- icons of buildings and items, rendered once from the 3D models ----------
export function renderIcons(renderer, mats, env) {
  const size = 96;
  const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.add(new THREE.HemisphereLight('#ffffff', '#6c7380', 1.6));
  const dl = new THREE.DirectionalLight('#ffffff', 2.6);
  dl.position.set(3, 6, 5);
  scene.add(dl);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const buf = new Uint8Array(size * size * 4);
  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = size;
  const g2 = cvs.getContext('2d');
  const img = g2.createImageData(size, size);
  const lin = new Uint8Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  const shot = (obj, dist = 1, elev = 0.6) => {
    scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    const d = (r / Math.sin((cam.fov * Math.PI) / 360)) * dist;
    cam.position.set(c.x + d * 0.55, c.y + d * elev, c.z + d * 0.75);
    cam.lookAt(c);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const s = ((size - 1 - y) * size + x) * 4, t = (y * size + x) * 4;
      const a = buf[s + 3];
      // premultiplied in the target: undo before encoding
      const un = (v) => (a ? Math.min(255, Math.round((v * 255) / a)) : 0);
      img.data[t] = lin[un(buf[s])]; img.data[t + 1] = lin[un(buf[s + 1])]; img.data[t + 2] = lin[un(buf[s + 2])]; img.data[t + 3] = a;
    }
    g2.putImageData(img, 0, 0);
    scene.remove(obj);
    return cvs.toDataURL('image/png');
  };
  const out = { b: {}, i: {} };
  try {
    for (const def of BUILDINGS) {
      const grp = new THREE.Group();
      if (def.kind === 'belt') {
        const G = beltGeometries();
        const tier = def.tier - 1;
        const tex = beltTexture(['#e0a83a', '#e2563f', '#3f92e0'][tier]);
        const sm = new THREE.MeshStandardMaterial({ map: tex });
        for (let k = 0; k < 2; k++) {
          const f = new THREE.Mesh(G.frame[0].metal, mats.metal); f.position.z = k - 0.5; grp.add(f);
          const s = new THREE.Mesh(G.surf[0], sm); s.position.z = k - 0.5; grp.add(s);
        }
        out.b[def.id] = shot(grp, 0.95, 0.75);
        tex.dispose(); sm.dispose();
        for (const x of [...G.frame.map((f) => f.metal), ...G.surf]) x.dispose();
        continue;
      }
      const model = buildingModel(def.id);
      for (const p of model.parts) for (const [k, g] of Object.entries(p.geos)) grp.add(new THREE.Mesh(g, mats[k]));
      out.b[def.id] = shot(grp, def.s === 1 ? 1.0 : 0.95);
    }
    const im = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25, envMap: env });
    for (const it of ITEMS) {
      im.color.set(it.color);
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(itemGeometry(it.shape), im));
      out.i[it.id] = shot(grp, 1.05, 0.7);
    }
    im.dispose();
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    rt.dispose();
  }
  return out;
}
