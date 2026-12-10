// The 3D landscape of a level, grown from its side profile: at the bridge (|z| small) the ground
// is exactly the profile the editor and the simulation use; further out the valley meanders and
// the banks rise into hills or mountains. Water, sky, sun, clouds, trees, rocks and a few
// buildings per landscape. Trees, rocks and props are instanced to keep draw calls low.
import * as THREE from 'three';
import { biomeOf, timeOf, rgb, mix } from './palette.js';
import { DECK_W, TRUSS_Z } from './materials.js';

export const QUALITY = {
  low: { name: 'Niedrig', pixel: 1, shadow: 0, trees: 0.35, aa: false, clouds: 6 },
  medium: { name: 'Mittel', pixel: 1.5, shadow: 1024, trees: 0.7, aa: true, clouds: 10 },
  high: { name: 'Hoch', pixel: 2, shadow: 2048, trees: 1, aa: true, clouds: 14 },
};

// ---------- seeded noise ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function noise2(seed) {
  const r = rng(seed), p = new Uint8Array(512);
  const base = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const grad = (h, x, y) => { const g = h & 7; const u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v); };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const n = (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y), A = p[X] + Y, B = p[X + 1] + Y;
    const a = grad(p[A], x, y) + u * (grad(p[B], x - 1, y) - grad(p[A], x, y));
    const b = grad(p[A + 1], x, y - 1) + u * (grad(p[B + 1], x - 1, y - 1) - grad(p[A + 1], x, y - 1));
    return (a + v * (b - a)) * 0.35;
  };
  const fbm = (x, y, o = 4) => { let s = 0, a = 1, f = 1, nn = 0; for (let i = 0; i < o; i++) { s += a * n(x * f + i * 7.1, y * f - i * 3.3); nn += a; a *= 0.5; f *= 2; } return s / nn; };
  const ridged = (x, y, o = 4) => { let s = 0, a = 1, f = 1, nn = 0; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(n(x * f + i * 5.7, y * f + i * 9.1) * 1.6); v = v * v; s += a * v; nn += a; a *= 0.5; f *= 2.1; } return s / nn; };
  return { n, fbm, ridged };
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const HILLS = { meadow: 9, river: 12, forest: 18, canyon: 16, mountain: 55, desert: 10, industry: 3, coast: 7, winter: 38, castle: 8 };

export class World {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.q = QUALITY[quality] || QUALITY.medium;
    this.scene = new THREE.Scene();
    this.time = 0;
    this.disposables = [];
    // section cut: everything in front of the bridge (z > constant) can be hidden, like the
    // cut of the 2D editor
    this.cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e5);
    this.cut = [this.cutPlane];
  }
  setCut(z) {
    this.cutPlane.constant = z;
    if (this.caps) { const on = z < 60; this.caps.visible = on; this.caps.position.z = z - 0.02; }
  }

  // ---------- terrain shape ----------
  // the profile as a function of x (highest surface there) for the far landscape
  profileY(x) {
    const g = this.ground;
    if (x <= g[0][0]) return g[0][1];
    if (x >= g[g.length - 1][0]) return g[g.length - 1][1];
    let best = -Infinity;
    for (let i = 0; i < g.length - 1; i++) {
      const a = g[i], b = g[i + 1];
      if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0])) continue;
      const y = Math.abs(b[0] - a[0]) < 1e-9 ? Math.max(a[1], b[1]) : a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
      if (y > best) best = y;
    }
    return best;
  }
  // how far a point at z is from the exact profile strip (0 at the bridge, 1 far away)
  far(z) { return smooth(DECK_W / 2 + 2.5, DECK_W / 2 + 34, Math.abs(z)); }
  meander(z) { return this.far(z) * (Math.sin(z / 47 + this.seed * 0.001) * 14 + Math.sin(z / 19) * 3); }
  // height offset of the far landscape at the profile position x (before the meander) and z
  lift(x, y, z) {
    const f = this.far(z);
    if (f <= 0) return 0;
    const N = this.N, hi = this.yHi, lo = this.yLo;
    const bank = hi > lo ? Math.max(0, Math.min(1, (y - lo) / (hi - lo))) : 1;
    let d = N.fbm(x / 38, z / 38) * 2.2 * f;
    d += bank * f * (N.fbm(x / 24 + 3, z / 24) * 3 + N.ridged(x / 60, z / 60) * 4);
    // hills and mountains beyond the banks, away from the gap
    const away = smooth(this.halfGap + 18, this.halfGap + 120, Math.abs(x - this.cx));
    d += (HILLS[this.biomeId] || 8) * away * (0.35 + N.ridged(x / 90, z / 90)) * Math.max(f, 0.35);
    // a low wall of the far mountains on the sides
    return d;
  }
  heightAt(x, z) {
    const px = x - this.meander(z);
    const y = this.profileY(px);
    return y + this.lift(px, y, z);
  }

  build(level, terrain) {
    this.level = level;
    this.terrain = terrain;
    this.biomeId = level.biome in HILLS ? level.biome : 'meadow';
    this.bio = biomeOf(level);
    this.tod = timeOf(level);
    this.seed = hashStr(level.id || 'x');
    this.N = noise2(this.seed);
    this.ground = level.ground;
    const st = level.anchors[level.start], go = level.anchors[level.goal];
    this.cx = (st[0] + go[0]) / 2;
    this.halfGap = Math.abs(go[0] - st[0]) / 2;
    const ys = level.ground.map((p) => p[1]);
    this.yHi = Math.max(...ys); this.yLo = Math.min(...ys);
    this.lights();
    this.sky();
    this.makeTerrain();
    this.water();
    this.roads();
    this.structures();
    this.sectionCaps();
    this.vegetation();
    this.props();
    this.clouds();
    return this;
  }

  track(o) { this.disposables.push(o); return o; }

  lights() {
    const t = this.tod, s = this.scene;
    const el = (t.sunEl * Math.PI) / 180, az = (t.sunAz * Math.PI) / 180;
    // the sun shines from the viewer's side (z > 0) so the side view is lit
    this.sunDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), 0.45 + 0.55 * Math.abs(Math.sin(az)) * Math.cos(el)).normalize();
    const hemi = new THREE.HemisphereLight(t.amb, t.ground, 1.05);
    s.add(hemi);
    const sun = new THREE.DirectionalLight(t.sun, 2.4);
    sun.position.copy(this.sunDir).multiplyScalar(160).add(new THREE.Vector3(this.cx, 0, 0));
    sun.target.position.set(this.cx, 0, 0);
    s.add(sun, sun.target);
    if (this.q.shadow) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(this.q.shadow, this.q.shadow);
      const r = Math.max(40, this.halfGap + 30);
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 420 });
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.04;
    }
    this.sun = sun;
    s.fog = new THREE.Fog(t.fog, 160, 900);
  }

  sky() {
    const t = this.tod;
    const geo = this.track(new THREE.SphereGeometry(1500, 32, 16));
    const mat = this.track(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(t.top) }, hor: { value: new THREE.Color(t.hor) }, sun: { value: this.sunDir.clone() }, sunCol: { value: new THREE.Color(t.sun) } },
      vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform vec3 sunCol; varying vec3 vd;
        void main(){ float h = max(vd.y, -0.1); vec3 c = mix(hor, top, pow(clamp(h, 0.0, 1.0), 0.55));
        if (vd.y < 0.0) c = hor * 0.92;
        float s = max(dot(normalize(vd), normalize(sun)), 0.0); c += sunCol * (pow(s, 600.0) * 1.6 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0); }`,
    }));
    const m = new THREE.Mesh(geo, mat);
    m.position.set(this.cx, 0, 0);
    m.frustumCulled = false;
    m.renderOrder = -1;
    this.scene.add(m);
    this.skyMesh = m;
    // a ring of distant mountains fading into the haze
    const seg = 96, ring = [], col = [];
    const N = this.N, hor = new THREE.Color(this.tod.fog), rockc = new THREE.Color(mix(this.bio.rock2, this.tod.fog, 0.45));
    const amp = this.biomeId === 'mountain' || this.biomeId === 'winter' ? 170 : this.biomeId === 'coast' ? 40 : 90;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, h = amp * (0.25 + N.ridged(Math.cos(a) * 3, Math.sin(a) * 3)) * (this.bio.sea && Math.sin(a) > 0.2 ? 0.05 : 1);
      const R = 760;
      ring.push(Math.cos(a) * R + this.cx, -30, Math.sin(a) * R, Math.cos(a) * R + this.cx, h, Math.sin(a) * R);
      col.push(hor.r, hor.g, hor.b, rockc.r, rockc.g, rockc.b);
    }
    const idx = [];
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g2 = this.track(new THREE.BufferGeometry());
    g2.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3));
    g2.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g2.setIndex(idx);
    const m2 = new THREE.Mesh(g2, this.track(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })));
    m2.renderOrder = -1;
    this.scene.add(m2);
  }

  makeTerrain() {
    const g = this.ground;
    // columns follow the profile path (vertical cliffs keep two columns at the same x)
    const cols = [];
    const ext = 260;
    const pts = [[g[0][0] - ext, g[0][1]], ...g, [g[g.length - 1][0] + ext, g[g.length - 1][1]]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const near = Math.abs((a[0] + b[0]) / 2 - this.cx) < this.halfGap + 40;
      const step = near ? 1.2 : 5;
      const n = Math.max(1, Math.ceil(L / step));
      for (let k = 0; k < n; k++) cols.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    cols.push(pts[pts.length - 1]);
    const rows = [];
    for (let z = -260; z <= 260;) { rows.push(z); const a = Math.abs(z); z += a < 8 ? 1 : a < 40 ? 3 : a < 120 ? 7 : 16; }
    const nc = cols.length, nr = rows.length;
    const pos = new Float32Array(nc * nr * 3), col = new Float32Array(nc * nr * 3);
    for (let j = 0; j < nr; j++) {
      const z = rows[j], m = this.meander(z);
      for (let i = 0; i < nc; i++) {
        const [x, y] = cols[i];
        const k = (j * nc + i) * 3;
        pos[k] = x + m; pos[k + 1] = y + this.lift(x, y, z); pos[k + 2] = z;
      }
    }
    const idx = [];
    for (let j = 0; j < nr - 1; j++) for (let i = 0; i < nc - 1; i++) {
      const a = j * nc + i, b = a + 1, c = a + nc, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // colours from slope, height and landscape
    const nrm = geo.attributes.normal.array, B = this.bio, N = this.N;
    const C = (hex) => rgb(hex);
    const grass = C(B.grass), grass2 = C(B.grass2), rock = C(B.rock), rock2 = C(B.rock2), bed = C(B.bed), soil = C(B.soil), snow = [0.95, 0.97, 1];
    const water = this.level.water;
    for (let v = 0; v < nc * nr; v++) {
      const k = v * 3, x = pos[k], y = pos[k + 1], z = pos[k + 2];
      const ny = nrm[k + 1];
      const vary = N.n(x * 0.15, z * 0.15) * 0.5 + 0.5;
      let c;
      if (ny < 0.6) c = lerp3(rock, rock2, vary);
      else if (ny < 0.8) c = lerp3(soil, rock, (0.8 - ny) * 5 * 0.7 + vary * 0.3);
      else c = lerp3(grass, grass2, vary);
      if (B.strata && ny < 0.85) { const s = 0.5 + 0.5 * Math.sin(y * 2.1 + N.n(x * 0.05, z * 0.05) * 3); c = lerp3(c, rock2, s * 0.45); }
      if (water != null && y < water + 0.6) c = lerp3(c, bed, Math.min(1, (water + 0.6 - y) * 0.9));
      if (B.snow != null && (B.snow < -50 ? ny > 0.62 : y > B.snow + N.fbm(x / 20, z / 20) * 6) && ny > 0.55) c = lerp3(c, snow, B.snow < -50 ? 0.85 : 0.9);
      if (B.concrete && Math.abs(z) < 40 && ny > 0.9 && Math.abs(x - this.cx) > this.halfGap + 4 && Math.abs(x - this.cx) < this.halfGap + 50) c = lerp3(c, [0.56, 0.55, 0.52], 0.6);
      const d = 0.92 + vary * 0.12;
      col[k] = c[0] * d; col[k + 1] = c[1] * d; col[k + 2] = c[2] * d;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = this.track(this.q.shadow ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, clippingPlanes: this.cut, side: THREE.DoubleSide, shadowSide: THREE.FrontSide }) : new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: this.cut, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.terrainMesh = mesh;
  }

  // the cut faces of the section view: ground and rocks as in the editor, water in front
  sectionCaps() {
    const g = new THREE.Group();
    const soil = new THREE.Color(this.bio.soil).multiplyScalar(0.8), rock = new THREE.Color(this.bio.rock2).multiplyScalar(0.85);
    const shapeOf = (poly) => { const sh = new THREE.Shape(); poly.forEach((p, i) => (i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]))); return sh; };
    const polys = this.terrain.polys;
    polys.forEach((poly, i) => {
      const geo = this.track(new THREE.ShapeGeometry(shapeOf(poly)));
      const m = new THREE.Mesh(geo, this.track(new THREE.MeshBasicMaterial({ color: i ? rock : soil, side: THREE.DoubleSide, fog: false })));
      g.add(m);
    });
    // a darker band along the surface, like the editor's outline
    if (this.level.water != null) {
      const x0 = this.terrain.x0, x1 = this.terrain.x1, wy = this.level.water;
      const sh = new THREE.Shape(); sh.moveTo(x0, wy); sh.lineTo(x1, wy); sh.lineTo(x1, this.terrain.minY - 30); sh.lineTo(x0, this.terrain.minY - 30); sh.closePath();
      const wm = new THREE.Mesh(this.track(new THREE.ShapeGeometry(sh)), this.track(new THREE.MeshBasicMaterial({ color: new THREE.Color(this.bio.water).multiplyScalar(0.75), transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: false, depthWrite: false })));
      wm.position.z = -0.04;
      wm.renderOrder = 1;
      g.add(wm);
    }
    g.visible = false;
    this.caps = g;
    this.scene.add(g);
  }

  water() {
    const L = this.level;
    if (L.water == null) return;
    // a tileable normal map from noise, scrolled along the river
    const S = 128, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d'), img = g.createImageData(S, S), N = noise2(7);
    const h = (x, y) => N.fbm((x / S) * 4, (y / S) * 4, 3) + N.n((x / S) * 16, (y / S) * 16) * 0.3;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = h((x + 1) % S, y) - h((x - 1 + S) % S, y), dy = h(x, (y + 1) % S) - h(x, (y - 1 + S) % S);
      const i = (y * S + x) * 4;
      img.data[i] = 128 + dx * 300; img.data[i + 1] = 128 + dy * 300; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const tex = this.track(new THREE.CanvasTexture(cv));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(30, 30);
    const col = new THREE.Color(this.bio.water);
    const mat = this.track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.12, metalness: 0.1, normalMap: tex, normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: this.level.biome === 'winter' ? 0.94 : 0.86, clippingPlanes: this.cut }));
    const geo = this.track(new THREE.PlaneGeometry(1400, 1400));
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(this.cx, L.water, 0);
    m.receiveShadow = !!this.q.shadow;
    this.scene.add(m);
    this.waterTex = tex;
  }

  // asphalt on the banks up to the road anchors, following the profile exactly
  roads() {
    const L = this.level, st = L.anchors[L.start], go = L.anchors[L.goal];
    const tex = this.track(asphaltTexture());
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const mat = this.track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 }));
    const strip = (x0, x1) => {
      const pos = [], uv = [], idx = [];
      const n = Math.ceil(Math.abs(x1 - x0) / 0.5);
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, y = this.terrain.surfaceY(x) + 0.03;
        pos.push(x, y, -DECK_W / 2, x, y, DECK_W / 2);
        uv.push(x / 6, 0, x / 6, 1);
        if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const geo = this.track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    strip(Math.max(this.terrain.x0, st[0] - 180), st[0]);
    strip(go[0], Math.min(this.terrain.x1, go[0] + 180));
  }

  // pylons, bearings under the anchors and the goal flag
  structures() {
    const L = this.level, parts = [];
    const concrete = [0.72, 0.7, 0.66], dark = [0.3, 0.31, 0.33], steel = [0.55, 0.57, 0.6];
    for (const p of L.pylons || []) {
      const h = p.y1 - p.y0;
      if (p.kind === 'bearing') { parts.push(box(1.2, h, DECK_W + 1.6, p.x, p.y0 + h / 2, 0, concrete)); continue; }
      for (const s of [-1, 1]) parts.push(box(1.1, h + 0.6, 1.1, p.x, p.y0 + h / 2 + 0.3, s * (TRUSS_Z + 0.9), concrete));
      if (h > 6) parts.push(box(1, 1, 2 * (TRUSS_Z + 0.9) + 1.1, p.x, p.y1 + 0.3, 0, concrete));
      parts.push(box(1.7, 0.6, 2 * (TRUSS_Z + 0.9) + 2, p.x, p.y0 - 0.1, 0, concrete));
    }
    for (const a of L.anchors) {
      parts.push(box(1.1, 0.7, 2 * TRUSS_Z + 1, a[0], a[1] - 0.45, 0, concrete));
      for (const s of [-1, 1]) parts.push(box(0.4, 0.25, 0.4, a[0], a[1] - 0.1, s * TRUSS_Z, steel));
    }
    // goal flag pole and a sign at the start
    const gx = L.goalX ?? L.anchors[L.goal][0] + 12, gy = this.terrain.surfaceY(gx);
    parts.push(box(0.15, 5, 0.15, gx, gy + 2.5, -DECK_W / 2 - 0.8, dark));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) parts.push(box(0.04, 0.4, 0.4, gx, gy + 4.6 - j * 0.4, -DECK_W / 2 - 0.6 + i * 0.4, (i + j) % 2 ? [0.08, 0.08, 0.08] : [0.95, 0.95, 0.95]));
    // traffic lights
    for (const sp of L.stops || []) {
      const y = this.stopY(sp.x);
      parts.push(box(0.15, 3.2, 0.15, sp.x, y + 1.6, DECK_W / 2 + 0.6, dark));
      parts.push(box(0.35, 0.9, 0.35, sp.x, y + 3.3, DECK_W / 2 + 0.6, [0.1, 0.1, 0.1]));
    }
    if (parts.length) {
      const m = new THREE.Mesh(this.track(merge(parts)), this.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
      m.castShadow = m.receiveShadow = !!this.q.shadow;
      this.scene.add(m);
    }
    // the traffic light lamp: a small coloured box the game switches
    this.lamps = [];
    for (const sp of L.stops || []) {
      const y = this.stopY(sp.x);
      const lm = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.2, 0.25, 0.2)), new THREE.MeshBasicMaterial({ color: '#ff3b30' }));
      lm.position.set(sp.x + 0.18, y + 3.45, DECK_W / 2 + 0.6);
      this.track(lm.material);
      this.scene.add(lm);
      this.lamps.push(lm);
    }
  }

  // a traffic light stands on the bank, or beside the deck when the stop is over the gap
  // (the road line between the two road anchors), not down on the river bed
  stopY(x) {
    const L = this.level, st = L.anchors[L.start], go = L.anchors[L.goal];
    if (x > st[0] && x < go[0]) return st[1] + ((go[1] - st[1]) * (x - st[0])) / (go[0] - st[0]);
    return Math.max(this.terrain.surfaceY(x), -60);
  }

  vegetation() {
    const B = this.bio, R = rng(this.seed ^ 0x9e3779b9);
    const types = B.trees || ['round'];
    const count = Math.round(1400 * (B.density || 0.5) * this.q.trees);
    const geos = { pine: treePine(false), snowpine: treePine(true), round: treeRound(), poplar: treePoplar(), shrub: treeShrub(), cactus: treeCactus() };
    const lists = {};
    const water = this.level.water;
    const st = this.level.anchors[this.level.start], go = this.level.anchors[this.level.goal];
    for (let tries = 0; tries < count * 4 && Object.values(lists).reduce((s, l) => s + l.length, 0) < count; tries++) {
      const x = this.cx + (R() - 0.5) * 520, z = (R() - 0.5) * 460;
      if (Math.abs(z) < 9) continue; // the road and the bridge
      if (Math.abs(z) < 16 && x > st[0] - 4 && x < go[0] + 4) continue;
      const y = this.heightAt(x, z);
      if (water != null && y < water + 0.5) continue;
      const e = 1.2, sl = Math.max(Math.abs(this.heightAt(x + e, z) - this.heightAt(x - e, z)), Math.abs(this.heightAt(x, z + e) - this.heightAt(x, z - e))) / (2 * e);
      if (sl > 0.7) continue;
      if (B.snow != null && B.snow > -50 && y > B.snow + 6) continue;
      // clumps: denser where the noise is high
      if (this.N.fbm(x / 40, z / 40) < -0.15 + R() * 0.2) continue;
      const t = types[Math.floor(R() * types.length)];
      (lists[t] || (lists[t] = [])).push([x, y - 0.2, z, 0.7 + R() * 0.7, R() * Math.PI * 2]);
    }
    // a few rocks
    const rocks = [];
    for (let i = 0; i < 160 * this.q.trees; i++) {
      const x = this.cx + (R() - 0.5) * 380, z = (R() - 0.5) * 360;
      if (Math.abs(z) < 7) continue;
      rocks.push([x, this.heightAt(x, z) - 0.3, z, 0.6 + R() * 2.2, R() * 6]);
    }
    lists.rock = rocks;
    geos.rock = rockGeo(this.bio);
    const mat = this.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, clippingPlanes: this.cut }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    for (const [t, list] of Object.entries(lists)) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(this.track(geos[t]), mat, list.length);
      list.forEach(([x, y, z, s, r], i) => { Q.setFromAxisAngle(Y, r); M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(s, s * (t === 'rock' ? 0.6 : 1), s)); im.setMatrixAt(i, M); });
      im.castShadow = !!this.q.shadow && t !== 'rock';
      im.receiveShadow = !!this.q.shadow;
      this.scene.add(im);
    }
    for (const g of Object.values(geos)) if (!this.disposables.includes(g)) this.track(g);
  }

  props() {
    const L = this.level, parts = [], R = rng(this.seed ^ 77);
    const st = L.anchors[L.start], go = L.anchors[L.goal];
    const place = (side, dx, dz) => { const x = side < 0 ? st[0] - dx : go[0] + dx; return [x, this.heightAt(x, dz), dz]; };
    const house = (x, y, z, w, d, h, wall, roof) => {
      parts.push(box(w, h, d, x, y + h / 2 - 0.2, z, wall));
      parts.push(prism(w + 0.6, h * 0.55, d + 0.6, x, y + h - 0.2, z, roof));
    };
    for (const p of this.bio.props || []) {
      if (p === 'farm') {
        const [x, y, z] = place(1, 28 + R() * 20, -26 - R() * 10); house(x, y, z, 9, 6, 4, [0.92, 0.89, 0.82], [0.62, 0.22, 0.16]);
        const [x2, y2, z2] = place(-1, 34 + R() * 20, 24 + R() * 12); house(x2, y2, z2, 12, 8, 6, [0.55, 0.36, 0.22], [0.36, 0.33, 0.3]);
      }
      if (p === 'factory') {
        for (let i = 0; i < 4; i++) {
          const side = i % 2 ? 1 : -1, [x, y, z] = place(side, 24 + i * 9, -(24 + R() * 30));
          const h = 8 + R() * 10;
          parts.push(box(16, h, 12, x, y + h / 2, z, [0.62, 0.64, 0.66]));
          parts.push(box(16.4, 0.6, 12.4, x, y + h, z, [0.42, 0.44, 0.47]));
          if (i < 2) parts.push(cyl(1.1, 22, x + 5, y + 11, z + 3, [0.6, 0.38, 0.32]));
        }
        for (let i = 0; i < 14; i++) {
          const side = R() < 0.5 ? 1 : -1, [x, y, z] = place(side, 14 + R() * 30, 22 + R() * 22);
          const cs = [[0.75, 0.2, 0.15], [0.15, 0.4, 0.7], [0.2, 0.55, 0.3], [0.85, 0.6, 0.15]][i % 4];
          parts.push(box(6, 2.6, 2.4, x, y + 1.3 + (i % 3 === 2 ? 2.6 : 0), z, cs));
        }
      }
      if (p === 'lighthouse') {
        const [x, y, z] = place(1, 30, -40);
        for (let k = 0; k < 6; k++) parts.push(cyl(1.8 - k * 0.12, 3, x, y + 1.5 + k * 3, z, k % 2 ? [0.85, 0.15, 0.12] : [0.96, 0.96, 0.96]));
        parts.push(cyl(1.4, 2, x, y + 19, z, [0.2, 0.22, 0.25]));
        const [hx, hy, hz] = place(-1, 30, 30); house(hx, hy, hz, 8, 6, 4, [0.9, 0.9, 0.86], [0.2, 0.32, 0.5]);
      }
      if (p === 'castle') {
        const [x, y, z] = place(1, 10, -16);
        parts.push(box(16, 8, 3, x + 6, y + 4, z, [0.62, 0.6, 0.55]));
        for (const dx of [-2, 14]) { parts.push(cyl(2.4, 13, x + dx, y + 6.5, z, [0.6, 0.58, 0.53])); parts.push(cone(3, 4, x + dx, y + 15, z, [0.45, 0.2, 0.15])); }
        for (let k = 0; k < 7; k++) parts.push(box(1.1, 1.2, 3.2, x + 0.5 + k * 2, y + 8.6, z, [0.6, 0.58, 0.53]));
      }
    }
    if (!parts.length) return;
    const m = new THREE.Mesh(this.track(merge(parts)), this.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, clippingPlanes: this.cut })));
    m.castShadow = m.receiveShadow = !!this.q.shadow;
    this.scene.add(m);
  }

  clouds() {
    if (this.level.biome === 'desert' && this.level.time === 'noon') return;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d'), R = rng(this.seed ^ 5);
    for (let i = 0; i < 14; i++) {
      const x = 30 + R() * 68, y = 50 + R() * 30, r = 16 + R() * 22;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    const tex = this.track(new THREE.CanvasTexture(cv));
    const tint = new THREE.Color(this.tod.hor).lerp(new THREE.Color('#ffffff'), 0.6);
    const mat = this.track(new THREE.SpriteMaterial({ map: tex, color: tint, transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
    this.cloudList = [];
    for (let i = 0; i < this.q.clouds; i++) {
      const s = new THREE.Sprite(mat);
      s.position.set(this.cx + (R() - 0.5) * 900, 110 + R() * 120, -100 - R() * 500);
      const k = 120 + R() * 180;
      s.scale.set(k, k * 0.45, 1);
      this.scene.add(s);
      this.cloudList.push(s);
    }
  }

  setLamp(i, green) { const l = this.lamps?.[i]; if (l) l.material.color.set(green ? '#38e07b' : '#ff3b30'); }

  update(dt) {
    this.time += dt;
    if (this.waterTex) { this.waterTex.offset.y = (this.time * 0.012) % 1; this.waterTex.offset.x = Math.sin(this.time * 0.1) * 0.01; }
    for (const c of this.cloudList || []) c.position.x += dt * 1.5;
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
    this.disposables.length = 0;
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose?.(); });
  }
}

// ---------- small geometry helpers (vertex-coloured, merged) ----------
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function colored(geo, c) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
export function box(w, h, d, x, y, z, c) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return colored(g, c); }
export function cyl(r, h, x, y, z, c, seg = 10) { const g = new THREE.CylinderGeometry(r, r, h, seg); g.translate(x, y, z); return colored(g, c); }
export function cone(r, h, x, y, z, c, seg = 10) { const g = new THREE.ConeGeometry(r, h, seg); g.translate(x, y, z); return colored(g, c); }
function prism(w, h, d, x, y, z, c) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(x, y, z - d / 2);
  return colored(g.index ? g.toNonIndexed() : g, c);
}
export function merge(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  for (const g of list) g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
function treePine(snow) {
  const parts = [cyl(0.25, 2.4, 0, 1.2, 0, [0.4, 0.28, 0.18], 6)];
  for (let i = 0; i < 3; i++) parts.push(cone(2.4 - i * 0.55, 3.2 - i * 0.3, 0, 2.6 + i * 1.7, 0, snow && i === 2 ? [0.93, 0.95, 0.98] : snow ? [0.28, 0.42, 0.34] : [0.16 + i * 0.03, 0.36 + i * 0.03, 0.2], 7));
  if (snow) parts.push(cone(1.9, 0.9, 0, 4.1, 0, [0.95, 0.97, 1], 7));
  return merge(parts);
}
function treeRound() {
  const g = new THREE.IcosahedronGeometry(2.3, 0); g.scale(1, 0.9, 1); g.translate(0, 4.2, 0);
  return merge([cyl(0.3, 3, 0, 1.5, 0, [0.42, 0.3, 0.2], 6), colored(g, [0.3, 0.52, 0.22])]);
}
function treePoplar() {
  const g = new THREE.IcosahedronGeometry(1.4, 0); g.scale(1, 3, 1); g.translate(0, 5.5, 0);
  return merge([cyl(0.22, 2.5, 0, 1.25, 0, [0.42, 0.32, 0.22], 6), colored(g, [0.36, 0.56, 0.24])]);
}
function treeShrub() { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1.2, 0.7, 1.2); g.translate(0, 0.5, 0); return merge([colored(g, [0.45, 0.48, 0.24])]); }
function treeCactus() {
  return merge([cyl(0.35, 4, 0, 2, 0, [0.3, 0.5, 0.28], 7), cyl(0.25, 1.6, 0.9, 2.6, 0, [0.3, 0.5, 0.28], 6), box(0.9, 0.3, 0.3, 0.45, 1.9, 0, [0.3, 0.5, 0.28]), cyl(0.22, 1.2, -0.8, 3, 0, [0.3, 0.5, 0.28], 6), box(0.8, 0.28, 0.28, -0.4, 2.5, 0, [0.3, 0.5, 0.28])]);
}
function rockGeo(bio) { const g = new THREE.DodecahedronGeometry(1, 0); return merge([colored(g, rgb(bio.rock))]); }
function asphaltTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3e44'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`; g.fillRect(Math.random() * 256, Math.random() * 128, 2, 2); }
  g.fillStyle = '#e8e8e2'; g.fillRect(0, 6, 256, 5); g.fillRect(0, 117, 256, 5);
  g.fillStyle = '#f2c94c'; g.fillRect(0, 61, 140, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
