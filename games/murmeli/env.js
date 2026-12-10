// Sky, light, fog, the mountains on the horizon, the sea of fog far below and the clouds.
// On the climb the light changes with the height: each part of the way has its own sky and
// the colours blend over the last metres before it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry } from './level.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
const ridge = (x, z) => { let v = 0, a = 0.6, f = 1; for (let i = 0; i < 5; i++) { v += a * (1 - Math.abs(vnoise(x * f + i * 5.3, z * f - i * 2.1))); a *= 0.5; f *= 2.05; } return v; };
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.03 + 3.1, z * 2.03 + 7.7) * 0.27 + vnoise(x * 4.1 + 9.4, z * 4.1 + 1.3) * 0.13;

const SKY_VS = 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FS = `
  uniform vec3 top; uniform vec3 hor; uniform vec3 low; uniform vec3 sunDir; uniform vec3 sunCol;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(hor, top, pow(smoothstep(-0.02, 0.65, h), 0.65));
    col = mix(col, low, smoothstep(0.0, -0.35, h));
    float s = max(dot(d, sunDir), 0.0);
    col += sunCol * (pow(s, 900.0) * 5.0 + pow(s, 18.0) * 0.32 + pow(s, 3.0) * 0.12);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const COLS = ['top', 'hor', 'low', 'fog', 'sun', 'hemiSky', 'hemiGround', 'cloud', 'cloudGlow', 'seaGlow'];
const NUMS = ['fogD', 'sunI', 'hemiI', 'sunElev', 'sunAzim'];
function prepTheme(T, base) {
  const o = {};
  for (const k of COLS) o[k] = new THREE.Color(T[k] || base[k] || (k === 'cloud' ? '#ffffff' : k === 'low' ? T.fog : '#a0aec3'));
  for (const k of NUMS) o[k] = T[k] ?? base[k] ?? 0;
  return o;
}

export class Env {
  constructor(scene, Q, theme, level, zones = null) {
    this.scene = scene;
    this.Q = Q;
    this.th = theme;
    const T = theme;
    const c = level.center, ext = Math.max(level.max.x - level.min.x, level.max.z - level.min.z) / 2 + 40;
    this.meshes = [];
    // sky
    const elev = THREE.MathUtils.degToRad(T.sunElev), az = THREE.MathUtils.degToRad(T.sunAzim);
    this.sunDir = new THREE.Vector3(Math.cos(elev) * Math.sin(az), Math.sin(elev), -Math.cos(elev) * Math.cos(az));
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(T.top) }, hor: { value: new THREE.Color(T.hor) }, low: { value: new THREE.Color(T.low || T.fog) }, sunDir: { value: this.sunDir.clone() }, sunCol: { value: new THREE.Color(T.sun) } },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(12000, 32, 16), this.skyMat);
    this.sky.renderOrder = -1;
    scene.add(this.sky);
    scene.fog = new THREE.FogExp2(T.fog, T.fogD ?? 0.0016);
    // light
    this.hemi = new THREE.HemisphereLight(T.hemiSky, T.hemiGround, T.hemiI ?? 1.15);
    scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(T.sun, T.sunI ?? 2.8));
    if (Q.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
      const cam = sun.shadow.camera;
      const r = Q.shadowRange;
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 1; cam.far = 160;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
    }
    scene.add(sun, sun.target);
    // the sea of fog below and the ring of peaks around it
    this.seaY = level.min.y - 12;
    this.baseY = this.seaY;
    this.buildMountains(c, ext, T, level);
    this.buildClouds(c, ext, level);
    // light per height: one key per part of the climb, at the height where it starts
    if (zones && zones.length > 1) {
      const base = { ...T, fogD: T.fogD ?? 0.0016, sunI: T.sunI ?? 2.8, hemiI: T.hemiI ?? 1.15 };
      this.keys = zones.map((z) => ({ y: z.y, t: prepTheme(z.theme, base) }));
      this.cur = prepTheme(T, base);
      this.lastY = null;
      const deck = zones.find((z) => z.theme && z.cloudDeck);
      if (deck) this.buildDeck(c, deck.y - 9, level);
    }
  }

  // a layer of clouds the climb passes through (outside the path, which stays near the middle)
  buildDeck(c, y, level) {
    const rnd = mulberry(17), n = this.Q.low ? 26 : 54;
    for (let i = 0; i < n; i++) {
      const g = this.cloudGeos[i % this.cloudGeos.length];
      const m = new THREE.Mesh(g, this.cloudMat);
      const a = (i / n) * Math.PI * 2 + rnd() * 0.2, r = 34 + rnd() * 80;
      m.position.set(c.x + Math.cos(a) * r, y + (rnd() - 0.5) * 5, c.z + Math.sin(a) * r);
      const s = 1.6 + rnd() * 2.4;
      m.scale.set(s * 1.6, s * 0.6, s * 1.2);
      m.rotation.y = rnd() * Math.PI;
      this.scene.add(m);
      this.clouds.push({ m, v: 0.3 + rnd() * 0.6, c, lim: 130, deck: true });
    }
  }

  // blend sky, fog and light for the height y
  applyHeight(y) {
    if (!this.keys || (this.lastY !== null && Math.abs(y - this.lastY) < 0.05)) return;
    this.lastY = y;
    const cur = this.cur, K = this.keys;
    for (const k of COLS) cur[k].copy(K[0].t[k]);
    for (const k of NUMS) cur[k] = K[0].t[k];
    for (let i = 1; i < K.length; i++) {
      const f = smooth(K[i].y - 24, K[i].y + 4, y);
      if (f <= 0) break;
      for (const k of COLS) cur[k].lerp(K[i].t[k], f);
      for (const k of NUMS) cur[k] += (K[i].t[k] - cur[k]) * f;
    }
    const u = this.skyMat.uniforms;
    u.top.value.copy(cur.top); u.hor.value.copy(cur.hor); u.low.value.copy(cur.low); u.sunCol.value.copy(cur.sun);
    const elev = THREE.MathUtils.degToRad(cur.sunElev), az = THREE.MathUtils.degToRad(cur.sunAzim);
    this.sunDir.set(Math.cos(elev) * Math.sin(az), Math.sin(elev), -Math.cos(elev) * Math.cos(az));
    u.sunDir.value.copy(this.sunDir);
    this.scene.fog.color.copy(cur.fog);
    this.scene.fog.density = cur.fogD;
    this.hemi.color.copy(cur.hemiSky); this.hemi.groundColor.copy(cur.hemiGround); this.hemi.intensity = cur.hemiI;
    this.sun.color.copy(cur.sun); this.sun.intensity = cur.sunI;
    if (this.mtnMat) this.mtnMat.emissive.copy(cur.hor).multiplyScalar(0.28);
    this.cloudMat.color.copy(cur.cloud);
    this.cloudMat.emissive.copy(cur.cloudGlow);
    if (this.sea) this.sea.material.emissive.copy(cur.seaGlow);
  }

  buildMountains(c, ext, T, level) {
    const Q = this.Q, R0 = ext + 1100, R1 = 9000, segA = Q.low ? 128 : 240;
    const rings = [];
    for (let r = R0; r < R1; r *= Q.low ? 1.1 : 1.06) rings.push(r);
    rings.push(R1);
    const base = this.baseY, top = level.max.y;
    const pos = [], col = [];
    const rock = [new THREE.Color(T.mtn?.[0] || '#868c96'), new THREE.Color(T.mtn?.[1] || '#7a808a'), new THREE.Color(T.mtn?.[2] || '#959aa2')];
    const haze = new THREE.Color(T.hor);
    const snow = new THREE.Color(T.snowCol || '#f1f5fa'), grass = new THREE.Color(T.valley || '#5d8a43'), tmp = new THREE.Color();
    const H = (x, z, r) => {
      const k = smooth(R0, R0 + 1400, r);
      let h = base - 80 + fbm(x * 0.004, z * 0.004) * 30;
      // single peaks and passes between them, not one long wall
      const rg = Math.max(0, ridge(x * 0.0008 + 3, z * 0.0008 - 7) - 0.28) / 0.85;
      h += Math.pow(rg, 1.7) * k * (T.mtnH ?? 950) * 1.15;
      h += smooth(R0 + 2500, R1, r) * 700 * Math.max(0, fbm(x * 0.0004, z * 0.0004) + 0.3);
      return h;
    };
    const P = [];
    for (let j = 0; j < rings.length; j++) {
      const row = [];
      for (let i = 0; i <= segA; i++) {
        const a = (i / segA) * Math.PI * 2, r = rings[j];
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        row.push([x, H(x - c.x, z - c.z, r), z]);
      }
      P.push(row);
    }
    const snowLine = top + (T.snowline ?? 120);
    const tri = (a, b, d) => {
      pos.push(...a, ...b, ...d);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz) || 1;
      const steep = Math.abs(ny / nl), y = (a[1] + b[1] + d[1]) / 3, rr = hash(a[0] * 0.01, a[2] * 0.01);
      if ((y > snowLine + rr * 160 && steep > 0.3) || y > snowLine + 380 + rr * 160) tmp.copy(snow);
      else tmp.copy(rock[Math.floor(rr * 3)]);
      // haze by distance instead of scene fog, so the far peaks stay visible
      const dist = Math.hypot((a[0] + b[0] + d[0]) / 3 - c.x, (a[2] + b[2] + d[2]) / 3 - c.z);
      tmp.lerp(haze, 0.3 + smooth(R0, R1, dist) * 0.5);
      for (let k = 0; k < 3; k++) col.push(tmp.r, tmp.g, tmp.b);
    };
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < segA; i++) {
      const a = P[j][i], b = P[j][i + 1], d = P[j + 1][i], e = P[j + 1][i + 1];
      tri(a, d, b); tri(b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, emissive: haze.clone().multiplyScalar(0.28) });
    this.mtnMat = mat;
    const m = new THREE.Mesh(g, mat);
    this.scene.add(m);
    this.meshes.push(m);
    // sea of fog below the islands: the peaks stand out of it
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g2 = cv.getContext('2d'), rr = mulberry(5);
    g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const x = rr() * 256, y = rr() * 256, r = 10 + rr() * 40;
      const gr = g2.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(176,190,212,0.28)'); gr.addColorStop(1, 'rgba(176,190,212,0)');
      g2.fillStyle = gr;
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { g2.save(); g2.translate(ox, oy); g2.fillRect(x - r, y - r, r * 2, r * 2); g2.restore(); }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(26, 26);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.seaTex = tex;
    const sea = new THREE.Mesh(new THREE.CircleGeometry(R1, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: T.sea || '#f3f7fc', map: tex, emissive: new THREE.Color(T.seaGlow || '#9aa9bf'), emissiveIntensity: 0.45 }));
    sea.position.set(c.x, this.seaY, c.z);
    this.scene.add(sea);
    this.meshes.push(sea);
    this.sea = sea;
  }

  buildClouds(c, ext, level) {
    const rnd = mulberry(91), n = this.Q.low ? 16 : 30;
    const puff = (seed) => {
      const r = mulberry(seed), parts = [];
      const k = 4 + Math.floor(r() * 4);
      for (let i = 0; i < k; i++) {
        const s = 1.6 + r() * 2.2;
        parts.push(new THREE.IcosahedronGeometry(s, 1).translate((i - k / 2) * 2.1 + r(), r() * 1.2, (r() - 0.5) * 2.4));
      }
      const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
      g.computeVertexNormals();
      return g;
    };
    const geos = (this.cloudGeos = [puff(1), puff(2), puff(3)]);
    this.cloudMat = new THREE.MeshLambertMaterial({ color: this.th.cloud || '#ffffff', emissive: new THREE.Color(this.th.cloudGlow || '#8796ad'), emissiveIntensity: 0.55, flatShading: true });
    this.clouds = [];
    for (let i = 0; i < n; i++) {
      const g = geos[i % 3];
      const m = new THREE.Mesh(g, this.cloudMat);
      const a = rnd() * Math.PI * 2, r = Math.max(40, ext * (0.4 + rnd() * 1.9));
      const band = rnd();
      const y = band < 0.45 ? this.seaY + 1 + rnd() * 4 : band < 0.85 ? level.min.y + rnd() * (level.max.y - level.min.y) : level.max.y + 20 + rnd() * 40;
      // clouds drift along x: keep them out of the band the climb stands in
      let oz = Math.sin(a) * r;
      if (Math.abs(oz) < 34) oz = (oz < 0 ? -1 : 1) * (34 + rnd() * 30);
      m.position.set(c.x + Math.cos(a) * r, y, c.z + oz);
      const s = 1 + rnd() * 2.2;
      m.scale.set(s * 1.4, s * 0.7, s);
      m.rotation.y = rnd() * Math.PI;
      this.scene.add(m);
      this.clouds.push({ m, v: 0.6 + rnd() * 1.2, c, lim: ext * 2.4 });
    }
  }

  // light and shadow camera follow the hero; sky follows the camera
  update(dt, hero, cam) {
    this.applyHeight(hero.y);
    this.sun.target.position.copy(hero);
    this.sun.position.copy(hero).addScaledVector(this.sunDir, 80);
    this.sun.target.updateMatrixWorld();
    this.sky.position.copy(cam);
    for (const cl of this.clouds) {
      if (cl.deck) continue;
      cl.m.position.x += cl.v * dt;
      if (cl.m.position.x > cl.c.x + cl.lim) cl.m.position.x -= cl.lim * 2;
    }
    if (this.seaTex) this.seaTex.offset.x += dt * 0.0016;
  }

  dispose() {
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); }
    this.sky.geometry.dispose(); this.skyMat.dispose();
    const seen = new Set();
    for (const cl of this.clouds) if (!seen.has(cl.m.geometry)) { seen.add(cl.m.geometry); cl.m.geometry.dispose(); }
    this.cloudMat.dispose();
    this.seaTex?.dispose();
  }
}
