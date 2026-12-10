// Rope Physics: the 2.5D view. The physics runs on the plane z = 0; everything is drawn as 3D
// geometry around that plane, seen by a perspective camera from slightly above. Touch and mouse
// positions are turned into play coordinates by a ray onto the same plane, so the perspective
// never moves anything off the plane.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Materials, buildTheme, TEX } from './themes.js';

export const QUALITY = {
  low: { label: 'Niedrig', pr: 1, shadows: false, shadowSize: 512, decor: 0.45 },
  medium: { label: 'Mittel', pr: 1.5, shadows: true, shadowSize: 1024, decor: 0.75 },
  high: { label: 'Hoch', pr: 2, shadows: true, shadowSize: 2048, decor: 1 },
};

const DEPTH = 1.2;
const FOV = 30, TILT = 0.11;
const lerp = (a, b, t) => a + (b - a) * t;

// texture coordinates from the position, so textures keep their size on every block
function planarUV(geo, s = 2) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    let u, v;
    if (nz >= nx && nz >= ny) { u = p.getX(i); v = p.getY(i); } else if (ny >= nx) { u = p.getX(i); v = p.getZ(i); } else { u = p.getZ(i); v = p.getY(i); }
    uv[i * 2] = u / s; uv[i * 2 + 1] = v / s;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// geometry of one physics shape in the body's frame
function shapeGeo(sh, depth, sphere) {
  if (sh.k === 'c') {
    const g = sphere ? new THREE.SphereGeometry(sh.r, 28, 18) : new THREE.CylinderGeometry(sh.r, sh.r, depth, 24);
    if (!sphere) g.rotateX(Math.PI / 2);
    g.translate(sh.x, sh.y, 0);
    return g;
  }
  const v = sh.v;
  if (v.length === 4) {
    const ex = v[1][0] - v[0][0], ey = v[1][1] - v[0][1], fx = v[2][0] - v[1][0], fy = v[2][1] - v[1][1];
    const w = Math.hypot(ex, ey), h = Math.hypot(fx, fy);
    if (Math.abs(ex * fx + ey * fy) < 1e-6 * w * h) {
      const r = Math.min(0.07, w * 0.3, h * 0.3);
      const g = new RoundedBoxGeometry(w, h, depth, 2, r);
      g.rotateZ(Math.atan2(ey, ex));
      g.translate((v[0][0] + v[2][0]) / 2, (v[0][1] + v[2][1]) / 2, 0);
      return g;
    }
  }
  const s = new THREE.Shape();
  v.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
  g.translate(0, 0, -(depth - 0.12) / 2);
  return g;
}

function bodyGeo(b, depth = DEPTH, uvScale = 2) {
  const parts = b.shapes.map((sh) => { const g = planarUV(shapeGeo(sh, depth, b.sphere && sh.k === 'c' && b.shapes.length === 1 && b.type === 'dynamic'), uvScale); return g.index ? g.toNonIndexed() : g; });
  const g = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  if (parts.length > 1) parts.forEach((p) => p.dispose());
  return g;
}

function pose(b, a) {
  let da = b.a - b.ra;
  if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
  return [lerp(b.rx, b.x, a), lerp(b.ry, b.y, a), b.ra + da * a];
}

// ---------- particles ----------
class Particles {
  constructor(n, additive) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n); this.s0 = new Float32Array(n);
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: TEX.glow() }, scale: { value: 400 } },
      vertexShader: 'uniform float scale; attribute float size; attribute float alpha; varying vec3 vC; varying float vA; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); }',
      vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }
  emit(x, y, z, vx, vy, vz, life, size, color, grav = -40) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.grav[i] = grav;
    const c = new THREE.Color(color);
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.max[i]);
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      const d = Math.exp(-dt * 1.8);
      this.vel[i * 3] *= d; this.vel[i * 3 + 1] *= d; this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = Math.min(1, k * 1.6);
      this.size[i] = this.s0[i] * (0.4 + 0.6 * k);
    }
    for (const a of ['position', 'color', 'size', 'alpha']) this.geo.attributes[a].needsUpdate = true;
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.mat.uniforms.map.value.dispose(); }
}

// ---------- ropes ----------
const ROPE_R = 0.065, RS = 6;
class RopeMesh {
  constructor(chain, mat) {
    this.chain = chain;
    const n = chain.n;
    this.pos = new Float32Array(n * (RS + 1) * 3);
    this.nor = new Float32Array(n * (RS + 1) * 3);
    const uv = new Float32Array(n * (RS + 1) * 2), idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j <= RS; j++) { uv[(i * (RS + 1) + j) * 2] = j / RS; uv[(i * (RS + 1) + j) * 2 + 1] = (i * chain.seg) / 0.6; }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < RS; j++) { const a = i * (RS + 1) + j, b = a + RS + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }
  update(alpha) {
    const c = this.chain, n = c.n, P = this.pos, N = this.nor;
    for (let i = 0; i < n; i++) {
      const x = lerp(c.rx[i], c.x[i], alpha), y = lerp(c.ry[i], c.y[i], alpha);
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      let tx = c.x[i1] - c.x[i0], ty = c.y[i1] - c.y[i0];
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const nx = -ty, ny = tx;
      for (let j = 0; j <= RS; j++) {
        const a = (j / RS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const k = (i * (RS + 1) + j) * 3;
        N[k] = nx * ca; N[k + 1] = ny * ca; N[k + 2] = sa;
        P[k] = x + N[k] * ROPE_R; P[k + 1] = y + N[k + 1] * ROPE_R; P[k + 2] = N[k + 2] * ROPE_R;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); }
}

function starGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const r = i % 2 ? 0.17 : 0.4, a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
  g.translate(0, 0, -0.05);
  return g;
}

// ---------- the view ----------
export class View {
  constructor(canvas, qname) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 700);
    const pm = new THREE.PMREMGenerator(r);
    this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.scene.environment = this.envTex;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);
    this.fxAdd = new Particles(500, true);
    this.fxNorm = new Particles(300, false);
    this.scene.add(this.fxAdd.points, this.fxNorm.points);
    this.themes = new Map();
    this.mats = new Map();
    this.items = [];
    this.ropes = new Map();
    this.size = { w: 1, h: 1, top: 0 };
    this.zoom = 1; this.panX = 0; this.panY = 0;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.hint = null;
    this.camIntro = 0;
    this.setQuality(qname);
    // shared geometries
    this.g = { star: starGeo(), sphere: new THREE.SphereGeometry(1, 24, 16), eye: new THREE.SphereGeometry(1, 14, 10), ring: new THREE.TorusGeometry(1, 0.12, 8, 32), cyl: new THREE.CylinderGeometry(1, 1, 1, 16) };
    this.glowTex = TEX.glow();
    this.ropeTex = TEX.rope(); this.ropeTex.repeat.set(1, 1);
    this.ropeMat = new THREE.MeshStandardMaterial({ map: this.ropeTex, roughness: 0.85 });
  }

  setQuality(name) {
    const q = (this.q = QUALITY[name] || QUALITY.medium);
    this.qname = name;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    this.renderer.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }

  // ---------- world and level ----------
  setWorld(wi, W, H) {
    if (this.world === wi && this.theme) return;
    if (this.theme) this.scene.remove(this.theme.group);
    let th = this.themes.get(wi);
    if (!th) { th = buildTheme(wi, W, H, this.q); this.themes.set(wi, th); }
    this.theme = th;
    this.world = wi;
    this.scene.add(th.group);
    this.scene.fog = new THREE.Fog(th.fog, th.fogNear ?? 60, th.fogFar ?? 260);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.sun.color.set(th.sun[0]); this.sun.intensity = th.sun[1];
    this.renderer.toneMappingExposure = th.exposure;
    if (!this.mats.has(wi)) this.mats.set(wi, new Materials(wi));
    this.M = this.mats.get(wi);
  }

  clearLevel() {
    for (const it of this.items) it.dispose?.();
    this.items = [];
    for (const r of this.ropes.values()) { this.levelGroup.remove(r.mesh); r.dispose(); }
    this.ropes.clear();
    this.levelGroup.traverse((o) => { if (o.geometry && !Object.values(this.g).includes(o.geometry)) o.geometry.dispose(); });
    this.levelGroup.clear();
    this.fxAdd.clear(); this.fxNorm.clear();
    this.hint = null;
  }

  build(L, skin) {
    this.clearLevel();
    this.L = L;
    this.skin = skin;
    this.setWorld(L.def.world ?? 0, L.W, L.H);
    const M = this.M, grp = this.levelGroup;
    // static bodies: one merged mesh per material
    const groups = new Map();
    for (const b of L.world.bodies) {
      if (b.type !== 'static') continue;
      const e = b.data?.ent;
      if (e && ['belt', 'fragile', 'spikes', 'magnet', 'plate'].includes(e.t)) continue;
      const key = e?.t === 'goal' ? 'goal' : b.mat === 'pad' ? 'goal' : b.mat;
      const g = bodyGeo(b, e?.t === 'goal' ? 1.5 : DEPTH);
      g.applyMatrix4(new THREE.Matrix4().makeRotationZ(b.a).setPosition(b.x, b.y, 0));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(g);
    }
    for (const [key, list] of groups) {
      const g = mergeGeometries(list);
      list.forEach((x) => x.dispose());
      const m = new THREE.Mesh(g, key === 'goal' ? M.goal() : M.surface(key));
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
    }
    for (const e of L.ents) {
      const f = this[`v_${e.t}`];
      if (f) { const it = f.call(this, e, L); if (it) this.items.push(it); }
    }
    // shadow camera around the play area
    const s = this.sun.shadow.camera, W = L.W, H = L.H;
    const dir = new THREE.Vector3(...this.theme.sunDir).normalize();
    this.sun.position.set(W / 2 + dir.x * 30, H / 2 + dir.y * 30, dir.z * 30);
    this.sun.target.position.set(W / 2, H / 2, 0);
    s.left = -W * 0.75; s.right = W * 0.75; s.top = H * 0.85; s.bottom = -H * 0.85; s.near = 5; s.far = 70;
    s.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.02;
    this.zoom = 1; this.panX = 0; this.panY = 0;
    this.camIntro = 1;
    this.fit();
  }

  dyn(e, mat, depth = DEPTH, uv = 2) {
    const m = new THREE.Mesh(bodyGeo(e.body, depth, uv), mat);
    m.castShadow = true; m.receiveShadow = true;
    this.levelGroup.add(m);
    return m;
  }

  // ---------- object visuals (v_<type>) ----------
  v_ball(e) {
    const b = e.body, r = b.shapes[0].r;
    const grp = new THREE.Group();
    const mat = this.M.ball(this.skin, b.mat);
    const ball = new THREE.Mesh(this.g.sphere, mat);
    ball.scale.setScalar(r); ball.castShadow = true; ball.receiveShadow = true;
    grp.add(ball);
    // the face: it does not roll with the ball, the eyes look where it goes
    let face = null, pupils = [];
    if (e.d.main) {
      face = new THREE.Group();
      const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }), black = new THREE.MeshStandardMaterial({ color: 0x15121a, roughness: 0.2 });
      for (const sx of [-1, 1]) {
        const ey = new THREE.Mesh(this.g.eye, white);
        ey.scale.set(r * 0.24, r * 0.29, r * 0.12); ey.position.set(sx * r * 0.34, r * 0.2, r * 0.9);
        const p = new THREE.Mesh(this.g.eye, black);
        p.scale.set(r * 0.12, r * 0.14, r * 0.07); p.position.set(sx * r * 0.34, r * 0.18, r * 0.99);
        face.add(ey, p); pupils.push([p, sx]);
      }
      const mouth = new THREE.Mesh(new THREE.TorusGeometry(r * 0.2, r * 0.035, 6, 14, Math.PI), black);
      mouth.rotation.z = Math.PI; mouth.position.set(0, -r * 0.18, r * 0.95);
      face.add(mouth);
      grp.add(face);
      this.mouth = mouth;
    }
    this.levelGroup.add(grp);
    let blink = 2 + Math.random() * 2, lx = 0, ly = 0;
    return {
      e, update: (a, t, dt) => {
        if (!e.alive) { grp.visible = false; return; }
        const [x, y, an] = pose(b, a);
        grp.position.set(x, y, 0);
        ball.rotation.z = an;
        if (face) {
          const sp = Math.hypot(b.vx, b.vy);
          const tx = sp > 3 ? b.vx / sp : 0, ty = sp > 3 ? b.vy / sp : -0.2;
          lx += (tx - lx) * Math.min(1, dt * 8); ly += (ty - ly) * Math.min(1, dt * 8);
          blink -= dt;
          const open = blink < 0 ? Math.max(0.1, Math.abs(blink + 0.06) / 0.06) : 1;
          if (blink < -0.12) blink = 2.5 + Math.random() * 3;
          const fear = Math.min(1, Math.max(0, (-b.vy - 25) / 30));
          for (const [p, sx] of pupils) {
            p.position.x = sx * r * 0.34 + lx * r * 0.1;
            p.position.y = r * 0.18 + ly * r * 0.1;
            p.scale.y = r * 0.14 * open * (1 + fear * 0.3);
          }
          face.children.forEach((c) => { if (c.geometry === this.g.eye && c.material.color.getHex() === 0xffffff) c.scale.y = r * 0.29 * open * (1 + fear * 0.25); });
          const won = this.L.state === 'won';
          if (this.mouth) { this.mouth.scale.set(won ? 1.3 : 1, won ? 1.4 : 1 - fear * 0.5, 1); }
          face.rotation.z = Math.sin(t * 2) * 0.04;
        }
      },
    };
  }

  v_crate(e) {
    const m = this.dyn(e, this.M.crate(e.body.mat), Math.min(e.d.w ?? 1, DEPTH), e.body.mat === 'metal' ? (e.d.w ?? 1) : 1);
    return { e, update: (a) => { m.visible = e.alive !== false; const [x, y, an] = pose(e.body, a); m.position.set(x, y, 0); m.rotation.z = an; } };
  }

  v_plank(e) {
    const m = this.dyn(e, this.M.surface(e.body.mat));
    let bolt = null;
    if (e.pivot) {
      bolt = new THREE.Mesh(this.g.cyl, new THREE.MeshStandardMaterial({ color: 0x8a8f98, metalness: 0.9, roughness: 0.3 }));
      bolt.scale.set(0.16, DEPTH + 0.3, 0.16); bolt.rotation.x = Math.PI / 2; bolt.position.set(e.pivot[0], e.pivot[1], 0);
      this.levelGroup.add(bolt);
    }
    return { e, update: (a) => { const [x, y, an] = pose(e.body, a); m.position.set(x, y, 0); m.rotation.z = an; } };
  }

  v_trapdoor(e) {
    const m = this.dyn(e, this.M.surface(e.body.mat));
    const hinge = new THREE.Mesh(this.g.cyl, new THREE.MeshStandardMaterial({ color: 0x6a6f78, metalness: 0.9, roughness: 0.35 }));
    hinge.scale.set(0.2, DEPTH + 0.2, 0.2); hinge.rotation.x = Math.PI / 2; hinge.position.set(e.d.x, e.d.y, 0);
    this.levelGroup.add(hinge);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.5), new THREE.MeshStandardMaterial({ color: 0xd04a3a, emissive: 0x501010 }));
    latch.position.set(e.d.x, e.d.y + 0.35, 0.45);
    this.levelGroup.add(latch);
    return { e, update: (a, t) => { const [x, y, an] = pose(e.body, a); m.position.set(x, y, 0); m.rotation.z = an; latch.visible = !e.on; latch.scale.setScalar(1 + Math.sin(t * 5) * 0.06); } };
  }

  v_spring(e) {
    const m = this.dyn(e, this.M.surface('metal'));
    const d = e.d, a0 = d.a ?? Math.PI / 2, ux = Math.cos(a0), uy = Math.sin(a0);
    const base = new THREE.Mesh(new RoundedBoxGeometry(d.w ?? 1.4, 0.3, DEPTH, 2, 0.06), this.M.surface('metal'));
    const bx = d.x - ux * 0.6, by = d.y - uy * 0.6;
    base.position.set(bx, by, 0); base.rotation.z = a0 - Math.PI / 2; this.levelGroup.add(base);
    const pts = [];
    for (let i = 0; i <= 120; i++) { const t = i / 120, ang = t * Math.PI * 2 * 6; pts.push(new THREE.Vector3(Math.cos(ang) * 0.32, t, Math.sin(ang) * 0.32)); }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.05, 6), new THREE.MeshStandardMaterial({ color: 0xc8ccd4, metalness: 1, roughness: 0.25 }));
    coil.castShadow = true;
    const holder = new THREE.Group(); holder.add(coil); holder.position.set(bx, by, 0); holder.rotation.z = a0 - Math.PI / 2;
    this.levelGroup.add(holder);
    return { e, update: (a, t) => {
      const [x, y, an] = pose(e.body, a); m.position.set(x, y, 0); m.rotation.z = an;
      const len = Math.max(0.15, (x - bx) * ux + (y - by) * uy - 0.15);
      coil.scale.set(1, len, 1);
      m.material.emissive?.setHex(e.on ? 0x000000 : 0x000000);
    } };
  }

  v_slider(e) {
    const d = e.d, len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    const rail = new THREE.Mesh(this.g.cyl, new THREE.MeshStandardMaterial({ color: 0x9aa2ad, metalness: 0.9, roughness: 0.25 }));
    rail.scale.set(0.07, len + 0.6, 0.07); rail.rotation.z = Math.atan2(d.y2 - d.y1, d.x2 - d.x1) - Math.PI / 2;
    rail.position.set((d.x1 + d.x2) / 2, (d.y1 + d.y2) / 2, -0.15); rail.castShadow = true;
    const car = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.55, 0.7, 2, 0.12), new THREE.MeshStandardMaterial({ color: 0x3a8ee8, metalness: 0.3, roughness: 0.35 }));
    car.castShadow = true;
    const grip = new THREE.Mesh(this.g.ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
    grip.scale.setScalar(0.62);
    this.levelGroup.add(rail, car, grip);
    return { e, update: (a, t) => { const [x, y] = pose(e.body, a); car.position.set(x, y, 0); grip.position.set(x, y, 0.4); grip.material.opacity = 0.35 + Math.sin(t * 4) * 0.25; grip.rotation.z = t; } };
  }

  v_mover(e) {
    const mat = e.t === 'door' ? this.M.surface(e.body.mat) : this.M.m('hazard', () => new THREE.MeshStandardMaterial({ map: this.M.t('hazard'), roughness: 0.6, metalness: 0.2 }));
    const m = this.dyn(e, mat, DEPTH, e.t === 'door' ? 2 : 1.2);
    return { e, update: (a) => { const [x, y, an] = pose(e.body, a); m.position.set(x, y, 0); m.rotation.z = an; } };
  }
  v_door(e) { return this.v_mover(e); }

  v_gear(e) {
    const m = this.dyn(e, this.M.m('gear', () => new THREE.MeshStandardMaterial({ color: 0xc28a3a, metalness: 0.75, roughness: 0.38 })), 0.9);
    const axle = new THREE.Mesh(this.g.cyl, new THREE.MeshStandardMaterial({ color: 0x3a3e45, metalness: 0.8, roughness: 0.4 }));
    axle.scale.set(0.25, 1.4, 0.25); axle.rotation.x = Math.PI / 2; axle.position.set(e.d.x, e.d.y, 0);
    this.levelGroup.add(axle);
    return { e, update: (a) => { const [x, y, an] = pose(e.body, a); m.position.set(x, y, 0); m.rotation.z = an; } };
  }

  v_belt(e) {
    const tex = this.M.t('belt').clone(); tex.needsUpdate = true;
    tex.repeat.set(e.d.w / 1.2, 1);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const g = new RoundedBoxGeometry(e.d.w, e.d.h, DEPTH, 2, Math.min(0.2, e.d.h / 2.2));
    const m = new THREE.Mesh(g, mat);
    m.position.set(e.d.x, e.d.y, 0); m.rotation.z = e.d.a || 0; m.castShadow = m.receiveShadow = true;
    this.levelGroup.add(m);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 3), new THREE.MeshBasicMaterial({ color: 0xffd23a }));
    arrow.position.set(e.d.x, e.d.y, DEPTH / 2 + 0.05); this.levelGroup.add(arrow);
    return { e, update: (a, t, dt) => {
      tex.offset.x -= ((e.body.surf || 0) * dt) / 1.2;
      arrow.rotation.z = (e.d.a || 0) + (e.body.surf >= 0 ? -Math.PI / 2 : Math.PI / 2);
      arrow.visible = !!e.body.surf;
    }, dispose: () => { tex.dispose(); mat.dispose(); } };
  }

  v_fragile(e) {
    const mat = this.M.surface(e.d.mat || 'ice');
    const m = new THREE.Mesh(planarUV(shapeGeo(e.body.shapes[0], DEPTH * 0.9, false)), mat);
    m.position.set(e.body.x, e.body.y, 0); m.rotation.z = e.body.a; m.castShadow = m.receiveShadow = true;
    this.levelGroup.add(m);
    return { e, update: () => { m.visible = e.alive; } };
  }

  v_spikes(e) {
    const d = e.d, n = Math.max(2, Math.round(d.w / 0.42));
    const base = new THREE.Mesh(new RoundedBoxGeometry(d.w, d.h * 0.35, DEPTH, 2, 0.05), this.M.surface('metal'));
    const grp = new THREE.Group(); grp.add(base); base.position.y = -d.h * 0.32;
    const cone = new THREE.ConeGeometry(0.17, d.h * 0.8, 6);
    const inst = new THREE.InstancedMesh(cone, this.M.surface('spikes'), n * 2);
    const mm = new THREE.Matrix4();
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { mm.makeTranslation(-d.w / 2 + (i + 0.5) * (d.w / n), d.h * 0.05, (k - 0.5) * 0.6); inst.setMatrixAt(i * 2 + k, mm); }
    inst.castShadow = true; grp.add(inst);
    grp.position.set(d.x, d.y, 0); grp.rotation.z = d.a || 0;
    this.levelGroup.add(grp);
    return null;
  }

  v_anchor(e) {
    const g = new THREE.Group();
    const plate = new THREE.Mesh(this.g.cyl, new THREE.MeshStandardMaterial({ color: 0xb9893a, metalness: 0.9, roughness: 0.3 }));
    plate.scale.set(0.2, 0.5, 0.2); plate.rotation.x = Math.PI / 2;
    const knob = new THREE.Mesh(this.g.sphere, plate.material); knob.scale.setScalar(0.13); knob.position.z = 0.25;
    g.add(plate, knob); g.position.set(e.d.x, e.d.y, 0);
    plate.castShadow = true;
    this.levelGroup.add(g);
    return null;
  }

  v_balloon(e) {
    const b = e.body, r = b.shapes[0].r;
    const colors = [0xe8384f, 0x3a8ee8, 0xf2b51a, 0x8e4fe8];
    const col = colors[(e.id || 'b').charCodeAt(0) % colors.length];
    const g = new THREE.Group();
    const s = new THREE.Mesh(this.g.sphere, new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }));
    s.scale.set(r, r * 1.1, r); s.castShadow = true;
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 8), s.material); knot.position.y = -r * 1.08; knot.rotation.z = Math.PI;
    g.add(s, knot);
    this.levelGroup.add(g);
    return { e, update: (a, t) => {
      if (!e.alive) { g.visible = false; return; }
      const [x, y] = pose(b, a);
      g.position.set(x, y, 0); g.rotation.z = Math.sin(t * 1.6 + x) * 0.06;
    } };
  }

  v_star(e, L) {
    const i = L.stars.indexOf(e);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 0.65, roughness: 0.22, emissive: 0xffa000, emissiveIntensity: 0.45 });
    const s = new THREE.Mesh(this.g.star, mat);
    s.position.set(e.d.x, e.d.y, 0); s.castShadow = true;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffd36a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(1.6, 1.6, 1); glow.position.set(e.d.x, e.d.y, -0.2);
    this.levelGroup.add(s, glow);
    let gone = 0;
    return { e, update: (a, t, dt) => {
      const got = this.L.got.has(i);
      if (got) gone = Math.min(1, gone + dt * 3);
      s.rotation.y = Math.sin(t * 1.6 + i) * 0.75;
      s.position.y = e.d.y + Math.sin(t * 2.4 + i) * 0.06 + gone * 0.8;
      s.scale.setScalar(1 + gone * 0.6);
      mat.opacity = 1 - gone; mat.transparent = gone > 0;
      glow.material.opacity = (0.45 + Math.sin(t * 3 + i) * 0.12) * (1 - gone);
      s.visible = gone < 1; glow.visible = gone < 1;
    }, dispose: () => { mat.dispose(); glow.material.dispose(); } };
  }

  v_goal(e) {
    const d = e.d, c = Math.cos(d.a || 0), sn = Math.sin(d.a || 0);
    const iw = d.w - 2 * d.th, ih = d.h - d.th;
    const cx = d.x - sn * (d.th + ih / 2), cy = d.y + c * (d.th + ih / 2);
    const glowM = new THREE.MeshBasicMaterial({ map: this.glowTex, color: 0x7dff9a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(iw * 1.3, ih * 1.6), glowM);
    glow.position.set(cx, cy, -0.5); glow.rotation.z = d.a || 0;
    // a marker above the container
    const mk = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 4), new THREE.MeshStandardMaterial({ color: 0x5cff8a, emissive: 0x1a8a3a, emissiveIntensity: 0.8, roughness: 0.4 }));
    const up = [-sn, c];
    mk.rotation.z = (d.a || 0) + Math.PI;
    this.levelGroup.add(glow, mk);
    return { e, update: (a, t) => {
      glowM.opacity = 0.18 + e.glow * 0.55 + Math.sin(t * 3) * 0.04;
      const k = d.h + 1.0 + Math.sin(t * 3) * 0.12;
      mk.position.set(d.x + up[0] * k, d.y + up[1] * k, 0);
      mk.rotation.y = t * 1.5;
      mk.visible = this.L.state !== 'won';
    }, dispose: () => { glowM.dispose(); } };
  }

  v_hook(e) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(this.g.ring, new THREE.MeshStandardMaterial({ color: 0xd8a640, metalness: 0.9, roughness: 0.3 }));
    ring.scale.setScalar(0.2); ring.castShadow = true;
    const pts = [], r = e.d.r ?? 2, n = 48;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    const circleG = new THREE.BufferGeometry().setFromPoints(pts);
    const circle = new THREE.LineLoop(circleG, new THREE.LineDashedMaterial({ color: 0xffe08a, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.8 }));
    circle.computeLineDistances();
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.07, depthWrite: false }));
    fill.position.z = -0.05;
    g.add(ring, circle, fill); g.position.set(e.d.x, e.d.y, 0);
    this.levelGroup.add(g);
    return { e, update: (a, t) => { circle.visible = fill.visible = !e.used; circle.rotation.z = t * 0.3; ring.rotation.y = e.used ? 0 : t; } };
  }

  v_fan(e) {
    const d = e.d, a0 = d.a ?? Math.PI / 2;
    const g = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.5, 24, 1, true), new THREE.MeshStandardMaterial({ color: e.t === 'puff' ? 0x5a6f8a : 0x8a939e, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }));
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24), housing.material); back.rotation.x = Math.PI / 2; back.position.y = -0.25;
    const blades = new THREE.Group();
    for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: 0x2a2e35, metalness: 0.5, roughness: 0.4 })); bl.position.x = 0.32; bl.rotation.x = 0.5; const p = new THREE.Group(); p.rotation.y = (i * Math.PI) / 2; p.add(bl); blades.add(p); }
    const hub = new THREE.Mesh(this.g.sphere, new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.4, roughness: 0.3 })); hub.scale.setScalar(0.14);
    blades.add(hub);
    g.add(housing, back, blades);
    housing.castShadow = true;
    g.position.set(d.x, d.y, 0); g.rotation.z = a0 - Math.PI / 2;
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0x40ff70 }));
    light.position.set(0.85, 0, 0.3); g.add(light);
    this.levelGroup.add(g);
    let acc = 0;
    return { e, update: (a, t, dt) => {
      blades.rotation.y += dt * e.k * 30;
      light.material.color.setHex(e.k > 0.5 ? 0x40ff70 : 0xff4040);
      acc += dt * e.k * (e.t === 'puff' ? 160 : 60);
      const ux = Math.cos(a0), uy = Math.sin(a0);
      while (acc > 1) {
        acc--;
        const q = (Math.random() - 0.5) * e.wid;
        const v = (d.speed ?? 30) * (0.5 + Math.random() * 0.4) * 0.35;
        this.fxNorm.emit(d.x + ux * 0.4 - uy * q, d.y + uy * 0.4 + ux * q, (Math.random() - 0.5) * 0.8, ux * v, uy * v, 0, e.len / v * 0.9, 0.22, 0xe8f6ff, 0);
      }
    } };
  }
  v_puff(e) { return this.v_fan(e); }

  v_magnet(e) {
    const d = e.d, g = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xd8333a, metalness: 0.5, roughness: 0.35 }), steel = new THREE.MeshStandardMaterial({ color: 0xcfd4dc, metalness: 0.9, roughness: 0.2 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.17, 10, 20, Math.PI), red); arc.rotation.z = Math.PI;
    for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.34), red); leg.position.set(sx * 0.38, 0.2, 0); const tip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.34), steel); tip.position.set(sx * 0.38, 0.5, 0); g.add(leg, tip); }
    g.add(arc);
    const block = new THREE.Mesh(new RoundedBoxGeometry(d.w ?? 1.1, d.h ?? 1.1, DEPTH, 2, 0.1), this.M.surface('metal'));
    block.position.z = -0.1; block.scale.set(1, 1, 0.6);
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x58a8ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    aura.scale.set(3, 3, 1);
    const root = new THREE.Group(); root.add(block, g, aura); g.position.z = 0.45; g.scale.setScalar(1.1);
    root.position.set(d.x, d.y, 0); root.rotation.z = d.a || 0;
    this.levelGroup.add(root);
    let acc = 0;
    return { e, update: (a, t, dt) => {
      aura.visible = e.mode !== 'off';
      aura.material.color.setHex(e.mode === 'rep' ? 0xff5050 : 0x58a8ff);
      aura.scale.setScalar(2.6 + Math.sin(t * 6) * 0.25);
      if (e.mode !== 'off') {
        acc += dt * 40;
        while (acc > 1) {
          acc--;
          const an = Math.random() * Math.PI * 2, r0 = e.mode === 'rep' ? 0.8 : e.range * 0.6, v = e.mode === 'rep' ? 4 : -r0 * 1.4;
          this.fxAdd.emit(d.x + Math.cos(an) * r0, d.y + Math.sin(an) * r0, 0.2, Math.cos(an) * v, Math.sin(an) * v, 0, 0.6, 0.2, e.mode === 'rep' ? 0xff6a5a : 0x6ab8ff, 0);
        }
      }
    } };
  }

  v_gzone(e) {
    const d = e.d;
    const tex = TEX.arrows(); tex.repeat.set(d.w / 1.6, d.h / 1.6);
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xc08cff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), mat);
    m.position.set(d.x, d.y, -0.6);
    const frameM = new THREE.MeshBasicMaterial({ color: 0xb48cff, transparent: true, opacity: 0.8 });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(d.w, d.h, 1.4)), frameM);
    edges.position.set(d.x, d.y, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(d.w, d.h, 1.4), new THREE.MeshBasicMaterial({ color: 0x9a6aff, transparent: true, opacity: 0.08, depthWrite: false }));
    box.position.copy(edges.position);
    const ang = Math.atan2(e.gy, e.gx) - Math.PI / 2;
    tex.center.set(0.5, 0.5); tex.rotation = ang + Math.PI;
    this.levelGroup.add(m, edges, box);
    return { e, update: (a, t, dt) => {
      const k = e.on ? 1 : 0.25;
      mat.opacity = 0.32 * k; frameM.opacity = 0.25 + 0.6 * k; box.material.opacity = 0.08 * k;
      if (e.on) { tex.offset.x += Math.cos(ang + Math.PI / 2) * dt * 0.6; tex.offset.y -= Math.sin(ang + Math.PI / 2) * dt * 0.6 * -1; }
    }, dispose: () => { tex.dispose(); mat.dispose(); } };
  }

  v_portal(e) {
    const d = e.d, r = d.r ?? 0.75;
    const col = d.color ?? (/b$|2$/.test(e.id) ? 0x4aa8ff : 0xff8a2a);
    const ring = new THREE.Mesh(this.g.ring, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 }));
    ring.scale.set(r * 1.05, r * 1.05, r * 1.2);
    const swirl = TEX.swirl(); swirl.center.set(0.5, 0.5);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ map: swirl, color: col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    const g = new THREE.Group(); g.add(ring, disc);
    g.position.set(d.x, d.y, 0);
    // the opening faces along a; seen from the front it stays round, a small tilt shows the side
    g.rotation.y = 0.0;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 3), new THREE.MeshBasicMaterial({ color: col }));
    arrow.position.set(d.x + e.nx * (r + 0.35), d.y + e.ny * (r + 0.35), 0.2); arrow.rotation.z = Math.atan2(e.ny, e.nx) - Math.PI / 2;
    this.levelGroup.add(g, arrow);
    return { e, update: (a, t) => { swirl.rotation = -t * 2.5; disc.material.opacity = e.on ? 0.85 : 0.15; ring.material.emissiveIntensity = e.on ? 0.9 : 0.1; }, dispose: () => swirl.dispose() };
  }

  v_switch(e) {
    const d = e.d, g = new THREE.Group();
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.4, 0.7, 2, 0.08), this.M.surface(this.world === 4 ? 'stone' : 'metal'));
    const lever = new THREE.Group();
    const stick = new THREE.Mesh(this.g.cyl, new THREE.MeshStandardMaterial({ color: 0x3a3e45, metalness: 0.8, roughness: 0.4 })); stick.scale.set(0.06, 0.8, 0.06); stick.position.y = 0.4;
    const knob = new THREE.Mesh(this.g.sphere, new THREE.MeshStandardMaterial({ color: 0xd8333a, roughness: 0.3, emissive: 0x300000 })); knob.scale.setScalar(0.17); knob.position.y = 0.82;
    lever.add(stick, knob); lever.position.y = 0.15;
    g.add(base, lever); g.position.set(d.x, d.y, 0.1);
    base.castShadow = stick.castShadow = true;
    this.levelGroup.add(g);
    let ang = d.on ? -0.5 : 0.5;
    return { e, update: (a, t, dt) => {
      const target = e.on ? -0.55 : 0.55;
      ang += (target - ang) * Math.min(1, dt * 14);
      lever.rotation.z = ang;
      knob.material.color.setHex(e.on ? 0x3ad86a : 0xd8333a);
      knob.material.emissive.setHex(e.on ? 0x0a4018 : 0x300000);
    } };
  }

  v_plate(e) {
    const d = e.d;
    const m = new THREE.Mesh(new RoundedBoxGeometry(d.w ?? 1.6, 0.25, DEPTH, 2, 0.06), this.M.surface(d.mat || 'stone'));
    m.position.set(d.x, d.y, 0); m.rotation.z = d.a || 0; m.castShadow = m.receiveShadow = true;
    const rune = new THREE.Mesh(new THREE.PlaneGeometry((d.w ?? 1.6) * 0.7, 0.14), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.2 }));
    rune.position.set(d.x, d.y, DEPTH / 2 + 0.01);
    this.levelGroup.add(m, rune);
    return { e, update: (a, t) => { m.position.y = d.y - (e.on ? 0.08 : 0); rune.material.opacity = e.on ? 0.9 : 0.15 + Math.min(1, e.held * 4) * 0.4; rune.material.color.setHex(e.on ? 0x7dff9a : 0xffd36a); } };
  }

  v_ring(e) {
    const d = e.d, r = d.r ?? 0.9;
    const mat = new THREE.MeshStandardMaterial({ color: 0x58c8ff, emissive: 0x1a6aa8, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 });
    const ring = new THREE.Mesh(this.g.ring, mat); ring.scale.set(r, r, r * 1.4); ring.position.set(d.x, d.y, 0);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: numTex(d.order ?? 1), transparent: true }));
    label.scale.set(0.55, 0.55, 1); label.position.set(d.x + r * 0.75, d.y + r * 0.75, 0.3);
    this.levelGroup.add(ring, label);
    return { e, update: (a, t) => { mat.color.setHex(e.passed ? 0x5cff8a : 0x58c8ff); mat.emissive.setHex(e.passed ? 0x1a8a3a : 0x1a6aa8); ring.rotation.y = e.passed ? 0 : Math.sin(t * 2) * 0.3; }, dispose: () => { label.material.map.dispose(); label.material.dispose(); mat.dispose(); } };
  }

  v_winch(e) {
    const d = e.d, g = new THREE.Group();
    const drum = new THREE.Mesh(this.g.cyl, new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 })); drum.scale.set(0.45, 0.9, 0.45); drum.rotation.x = Math.PI / 2;
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), new THREE.MeshStandardMaterial({ color: 0xd8333a, metalness: 0.4, roughness: 0.4 })); crank.position.set(0, 0.3, 0.55);
    const ck = new THREE.Group(); ck.add(crank); ck.position.z = 0;
    g.add(drum, ck); g.position.set(d.x, d.y, 0);
    drum.castShadow = true;
    this.levelGroup.add(g);
    return { e, update: (a, t, dt) => { if (e.winding && e.alive) ck.rotation.z += dt * 6; } };
  }

  v_pulley(e) {
    const d = e.d;
    const wm = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, metalness: 0.85, roughness: 0.3 });
    for (const w of [d.w1, d.w2]) { const m = new THREE.Mesh(this.g.cyl, wm); m.scale.set(0.32, 0.5, 0.32); m.rotation.x = Math.PI / 2; m.position.set(w[0], w[1], 0); m.castShadow = true; this.levelGroup.add(m); }
    const mid = new THREE.Mesh(this.g.cyl, this.ropeMat);
    const dx = d.w2[0] - d.w1[0], dy = d.w2[1] - d.w1[1], l = Math.hypot(dx, dy);
    mid.scale.set(ROPE_R, l, ROPE_R); mid.rotation.z = Math.atan2(dy, dx) - Math.PI / 2; mid.position.set((d.w1[0] + d.w2[0]) / 2, (d.w1[1] + d.w2[1]) / 2, 0);
    this.levelGroup.add(mid);
    return { e, update: () => { mid.visible = e.mid; } };
  }

  // ---------- per frame ----------
  frame(L, alpha, dt, t) {
    if (!L) return;
    // ropes: a mesh for every visible chain
    const live = new Set(L.chains);
    for (const [c, r] of this.ropes) if (!live.has(c)) { this.levelGroup.remove(r.mesh); r.dispose(); this.ropes.delete(c); }
    for (const c of L.chains) {
      let r = this.ropes.get(c);
      if (!r) { r = new RopeMesh(c, this.ropeMat); this.ropes.set(c, r); this.levelGroup.add(r.mesh); }
      r.update(alpha);
    }
    for (const it of this.items) it.update?.(alpha, t, dt);
    this.fxAdd.update(dt); this.fxNorm.update(dt);
    this.theme?.update(dt, t);
    if (this.hint) {
      const h = this.hint;
      const p = h.pos();
      if (p) { h.mesh.visible = true; h.mesh.position.set(p[0], p[1], 0.6); const k = 1 + Math.sin(t * 6) * 0.15; h.mesh.scale.setScalar(0.75 * k); }
      else h.mesh.visible = false;
    }
    if (this.camIntro > 0) { this.camIntro = Math.max(0, this.camIntro - dt * 1.6); this.fit(); }
    this.renderer.render(this.scene, this.camera);
  }

  setHint(posFn) {
    if (this.hint) { this.levelGroup.remove(this.hint.mesh); this.hint = null; }
    if (!posFn) return;
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.92, 40), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }));
    mesh.renderOrder = 10;
    this.levelGroup.add(mesh);
    this.hint = { pos: posFn, mesh };
  }

  // ---------- effects ----------
  effect(ev) {
    const A = this.fxAdd, N = this.fxNorm, R = Math.random;
    switch (ev.type) {
      case 'cut':
        for (let i = 0; i < 16; i++) { const a = R() * Math.PI * 2, v = 3 + R() * 7; N.emit(ev.x, ev.y, 0.2, Math.cos(a) * v, Math.sin(a) * v, (R() - 0.5) * 3, 0.5 + R() * 0.4, 0.16, 0xd8b47a); }
        for (let i = 0; i < 8; i++) { const a = R() * Math.PI * 2, v = 6 + R() * 6; A.emit(ev.x, ev.y, 0.3, Math.cos(a) * v, Math.sin(a) * v, 0, 0.25, 0.3, 0xfff2c0, 0); }
        break;
      case 'star':
        for (let i = 0; i < 26; i++) { const a = R() * Math.PI * 2, v = 4 + R() * 8; A.emit(ev.x, ev.y, 0.2, Math.cos(a) * v, Math.sin(a) * v, (R() - 0.5) * 4, 0.6 + R() * 0.5, 0.35, R() < 0.5 ? 0xffd23a : 0xfff4c0, -10); }
        break;
      case 'hit':
        if (ev.v > 14) for (let i = 0; i < Math.min(10, ev.v / 4); i++) { const a = R() * Math.PI, v = 2 + R() * 4; N.emit(ev.x, ev.y, (R() - 0.5) * 0.8, Math.cos(a) * v, Math.sin(a) * v * 0.6, 0, 0.5, 0.25, this.world === 2 ? 0xffffff : this.world === 4 ? 0xc9a46b : 0xb9a080, -15); }
        break;
      case 'pop':
        for (let i = 0; i < 22; i++) { const a = R() * Math.PI * 2, v = 5 + R() * 8; N.emit(ev.x, ev.y, 0, Math.cos(a) * v, Math.sin(a) * v, (R() - 0.5) * 4, 0.6, 0.22, ev.kind === 'spikes' ? 0xff6a3a : 0xe8384f, -40); }
        break;
      case 'break':
        for (let i = 0; i < 40; i++) { const a = R() * Math.PI * 2, v = 3 + R() * 9; N.emit(ev.x + (R() - 0.5) * ev.w, ev.y + (R() - 0.5) * ev.h, (R() - 0.5), Math.cos(a) * v, Math.sin(a) * v, (R() - 0.5) * 4, 0.9, 0.24, ev.mat === 'glass' ? 0xd8f0ff : 0xbfe8ff, -60); }
        break;
      case 'portal':
        for (const [x, y] of [[ev.x, ev.y], [ev.x2, ev.y2]]) for (let i = 0; i < 18; i++) { const a = R() * Math.PI * 2, v = 3 + R() * 5; A.emit(x, y, 0.2, Math.cos(a) * v, Math.sin(a) * v, 0, 0.5, 0.3, 0x9ad8ff, 0); }
        break;
      case 'attach':
        for (let i = 0; i < 12; i++) { const a = R() * Math.PI * 2, v = 2 + R() * 3; A.emit(ev.x, ev.y, 0.3, Math.cos(a) * v, Math.sin(a) * v, 0, 0.4, 0.28, 0xffe08a, 0); }
        break;
      case 'win': {
        const g = this.L?.goals[0];
        const x = g?.d?.x ?? this.L.W / 2, y = (g?.d?.y ?? 1) + (g?.d?.h ?? 1);
        for (let i = 0; i < 70; i++) { const a = Math.PI * (0.15 + R() * 0.7), v = 8 + R() * 12; N.emit(x, y, (R() - 0.5), Math.cos(a) * v, Math.sin(a) * v, (R() - 0.5) * 3, 1.4 + R(), 0.22, [0xff5a5a, 0xffd23a, 0x5cff8a, 0x58c8ff, 0xd88aff][i % 5], -30); }
        break;
      }
      case 'toggle': case 'switch':
        for (let i = 0; i < 10; i++) { const a = R() * Math.PI * 2, v = 2 + R() * 3; A.emit(ev.x, ev.y, 0.5, Math.cos(a) * v, Math.sin(a) * v, 0, 0.35, 0.25, 0xfff2b0, 0); }
        break;
      default:
    }
  }

  // ---------- camera ----------
  resize(w, h, top = 0) {
    this.size = { w: Math.max(1, w), h: Math.max(1, h), top: Math.min(top, h * 0.4) };
    this.renderer.setSize(this.size.w, this.size.h, false);
    this.fit();
  }

  fit() {
    const { w, h, top } = this.size, L = this.L;
    const W = L ? L.W : 16, H = L ? L.H : 10;
    const vh = h - top;
    const cam = this.camera;
    cam.aspect = w / vh;
    cam.setViewOffset(w, vh, 0, -top, w, h);
    const tf = Math.tan((FOV * Math.PI) / 360);
    const mx = 0.5, my = 0.55;
    let D = Math.max((H / 2 + my) / tf, (W / 2 + mx) / (tf * cam.aspect)) * 1.05;
    D /= this.zoom;
    const ease = this.camIntro * this.camIntro;
    D *= 1 + ease * 0.35;
    const tx = W / 2 + this.panX, ty = H / 2 + this.panY;
    const tilt = TILT + ease * 0.12;
    cam.position.set(tx, ty + D * Math.sin(tilt), D * Math.cos(tilt));
    cam.lookAt(tx, ty, 0);
    cam.updateProjectionMatrix();
  }

  setZoom(z, fx, fy) {
    const L = this.L; if (!L) return;
    const nz = Math.min(2.6, Math.max(1, z));
    if (fx != null) {
      // keep the point under the cursor in place
      const k = 1 - this.zoom / nz;
      this.panX += (fx - (L.W / 2 + this.panX)) * k;
      this.panY += (fy - (L.H / 2 + this.panY)) * k;
    }
    this.zoom = nz;
    this.clampPan();
    this.fit();
  }
  pan(dx, dy) { this.panX += dx; this.panY += dy; this.clampPan(); this.fit(); }
  clampPan() {
    const L = this.L; if (!L) return;
    const fx = (L.W / 2) * (1 - 1 / this.zoom), fy = (L.H / 2) * (1 - 1 / this.zoom);
    this.panX = Math.max(-fx, Math.min(fx, this.panX)); this.panY = Math.max(-fy, Math.min(fy, this.panY));
    if (this.zoom <= 1.001) { this.panX = 0; this.panY = 0; }
  }

  // screen position (CSS px within the canvas) to the play plane
  pick(px, py) {
    const { w, h } = this.size;
    const ndc = new THREE.Vector2((px / w) * 2 - 1, -(py / h) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(this.plane, p)) return null;
    return [p.x, p.y];
  }
  // world units per CSS pixel at the plane (for touch tolerances)
  unitPerPx() {
    const a = this.pick(this.size.w / 2, this.size.h / 2), b = this.pick(this.size.w / 2 + 100, this.size.h / 2);
    return a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) / 100 : 0.02;
  }
  toScreen(x, y) {
    const v = new THREE.Vector3(x, y, 0).project(this.camera);
    return [((v.x + 1) / 2) * this.size.w, ((1 - v.y) / 2) * this.size.h];
  }

  dispose() {
    this.clearLevel();
    for (const th of this.themes.values()) th.group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    for (const m of this.mats.values()) m.dispose();
    for (const g of Object.values(this.g)) g.dispose();
    this.fxAdd.dispose(); this.fxNorm.dispose();
    this.glowTex.dispose(); this.ropeTex.dispose(); this.ropeMat.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
  }
}

function numTex(n) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#0d1420'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 32, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
