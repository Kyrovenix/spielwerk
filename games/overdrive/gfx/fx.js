// Particles and car effects: smoke, sparks, debris, nitro flames, shockwave rings, skid
// marks, rain, snow and light flares.
import * as THREE from 'three';
import { particleTex } from './textures.js';
import { clamp, lerp } from '../util.js';

const _v = new THREE.Vector3(), _v4 = new THREE.Vector4();

class PointPool {
  constructor(max, tex, blending, depthWrite = false) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.age = new Float32Array(max); this.life = new Float32Array(max); this.grow = new Float32Array(max); this.a0 = new Float32Array(max); this.drag = new Float32Array(max); this.grav = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uScale: { value: 600 } },
      vertexShader: 'attribute float aSize; attribute vec4 aColor; varying vec4 vC; uniform float uScale; void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb * t.rgb, vC.a * t.a); }',
      transparent: true, depthWrite, blending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.onBeforeRender = (r, s, cam) => { r.getCurrentViewport(_v4); mat.uniforms.uScale.value = _v4.w / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov || 60) / 2)); };
  }
  add(x, y, z, vx, vy, vz, size, life, r, g, b, a, grow = 1, drag = 1, grav = 0) {
    let i = this.n;
    if (i >= this.max) i = Math.floor(Math.random() * this.max); else this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a; this.a0[i] = a;
    this.size[i] = size; this.age[i] = 0; this.life[i] = life; this.grow[i] = grow; this.drag[i] = drag; this.grav[i] = grav;
  }
  update(dt) {
    let n = this.n;
    for (let i = 0; i < n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { n--; this.swap(i, n); i--; continue; }
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt; this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const t = this.age[i] / this.life[i];
      this.col[i * 4 + 3] = this.a0[i] * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
    }
    this.n = n;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true; g.attributes.aColor.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
  }
  swap(i, j) {
    for (const [arr, w] of [[this.pos, 3], [this.vel, 3], [this.col, 4]]) for (let k = 0; k < w; k++) arr[i * w + k] = arr[j * w + k];
    this.size[i] = this.size[j]; this.age[i] = this.age[j]; this.life[i] = this.life[j]; this.grow[i] = this.grow[j]; this.a0[i] = this.a0[j]; this.drag[i] = this.drag[j]; this.grav[i] = this.grav[j];
  }
}

class Sparks {
  constructor(max) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.age = new Float32Array(max); this.life = new Float32Array(max);
    this.verts = new Float32Array(max * 6); this.cols = new Float32Array(max * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.verts, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.cols, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lines.frustumCulled = false;
  }
  add(x, y, z, vx, vy, vz, life) {
    let i = this.n; if (i >= this.max) i = Math.floor(Math.random() * this.max); else this.n++;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz; this.age[i] = 0; this.life[i] = life;
  }
  update(dt, groundY) {
    let n = this.n;
    for (let i = 0; i < n; i++) {
      this.age[i] += dt;
      if (this.age[i] > this.life[i]) { n--; for (let k = 0; k < 3; k++) { this.p[i * 3 + k] = this.p[n * 3 + k]; this.v[i * 3 + k] = this.v[n * 3 + k]; } this.age[i] = this.age[n]; this.life[i] = this.life[n]; i--; continue; }
      this.v[i * 3 + 1] -= 14 * dt;
      for (let k = 0; k < 3; k++) this.p[i * 3 + k] += this.v[i * 3 + k] * dt;
    }
    this.n = n;
    for (let i = 0; i < n; i++) {
      const t = 1 - this.age[i] / this.life[i];
      for (let k = 0; k < 3; k++) { this.verts[i * 6 + k] = this.p[i * 3 + k]; this.verts[i * 6 + 3 + k] = this.p[i * 3 + k] - this.v[i * 3 + k] * 0.025; }
      this.cols[i * 6] = 3 * t; this.cols[i * 6 + 1] = 1.6 * t; this.cols[i * 6 + 2] = 0.4 * t;
      this.cols[i * 6 + 3] = 1.2 * t; this.cols[i * 6 + 4] = 0.4 * t; this.cols[i * 6 + 5] = 0.05 * t;
    }
    const g = this.lines.geometry; g.setDrawRange(0, n * 2); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
}

// nitro flame cone with a flickering gradient
const flameMat = (color) => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(color) }, uPow: { value: 0 } },
  vertexShader: 'varying vec2 vUv; varying float vY; uniform float uTime, uPow; void main(){ vUv = uv; vec3 p = position; float w = 1.0 + 0.25 * sin(uTime * 60.0 + p.y * 14.0); p.xz *= w; vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
  fragmentShader: 'varying vec2 vUv; varying float vY; uniform vec3 uCol; uniform float uTime, uPow; float h(float x){ return fract(sin(x) * 43758.5); } void main(){ float t = vY; float core = smoothstep(0.0, 0.9, t); float n = h(floor(vUv.x * 12.0) + floor(uTime * 40.0)) * 0.3; vec3 c = mix(uCol * 1.25, vec3(1.35, 1.3, 1.2), pow(core, 3.0)); float a = core * (0.65 + n) * uPow; gl_FragColor = vec4(c * a, a); }',
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
const NCOL = { 1: 0x2a7bff, 2: 0xff8a1a, 3: 0xb04bff, 4: 0xff5a1a };

export class FX {
  constructor(scene, q, env) {
    this.scene = scene; this.q = q; this.env = env;
    const pk = q.particles || 1;
    this.smoke = new PointPool(Math.round(1500 * pk), particleTex('smoke'), THREE.NormalBlending);
    this.glow = new PointPool(Math.round(800 * pk), particleTex('glow'), THREE.AdditiveBlending);
    this.sparks = new Sparks(Math.round(900 * pk));
    scene.add(this.smoke.points, this.glow.points, this.sparks.lines);
    this.amb = new THREE.Color(env.hemi.sky).lerp(new THREE.Color(env.fog.color), 0.5).multiplyScalar(env.time === 'night' ? 0.35 : 0.85);
    // debris
    this.debris = []; this.debrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.18, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 160);
    this.debrisMesh.count = 0; this.debrisMesh.frustumCulled = false; this.debrisMesh.castShadow = true;
    this.debrisMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(160 * 3), 3);
    scene.add(this.debrisMesh);
    // rings
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2);
    // skid marks
    this.skidMax = q.skids ? 5000 : 0;
    if (this.skidMax) {
      this.skidPos = new Float32Array(this.skidMax * 12); this.skidI = 0; this.skidCount = 0;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.skidPos, 3).setUsage(THREE.DynamicDrawUsage));
      const idx = new Uint32Array(this.skidMax * 6); for (let i = 0; i < this.skidMax; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6); }
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
      this.skidMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: env.wet ? 0.25 : 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide }));
      this.skidMesh.frustumCulled = false; this.skidMesh.renderOrder = 2;
      scene.add(this.skidMesh);
    }
    this.skidLast = new Map();
    this.flames = new Map(); this.time = 0;
    // weather
    if (q.weather && (env.rain || env.snow)) this.makeWeather(env.rain ? 'rain' : 'snow', pk);
  }

  makeWeather(kind, pk) {
    const n = Math.round((kind === 'rain' ? 5000 : 3500) * Math.min(2, pk));
    this.wKind = kind; this.wN = n;
    this.wp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.wp[i * 3] = (Math.random() - 0.5) * 70; this.wp[i * 3 + 1] = Math.random() * 40 - 10; this.wp[i * 3 + 2] = (Math.random() - 0.5) * 70; }
    if (kind === 'rain') {
      const v = new Float32Array(n * 6);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3).setUsage(THREE.DynamicDrawUsage));
      this.weather = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.38, depthWrite: false }));
    } else {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      this.weather = new THREE.Points(g, new THREE.PointsMaterial({ map: particleTex('flake'), size: 0.22, transparent: true, depthWrite: false, opacity: 0.9 }));
    }
    this.weather.frustumCulled = false;
    this.scene.add(this.weather);
  }

  // ---------- emitters ----------
  puff(x, y, z, vx, vy, vz, size = 1.5, life = 1.4, a = 0.5) {
    const c = this.amb; this.smoke.add(x, y, z, vx, vy, vz, size, life, c.r * 1.1, c.g * 1.1, c.b * 1.1, a, size * 1.6, 1.6, -0.6);
  }
  dust(x, y, z, n = 12, col = 0xc8b08a) {
    const c = new THREE.Color(col).multiplyScalar(this.env.time === 'night' ? 0.4 : 0.9);
    for (let i = 0; i < n; i++) this.smoke.add(x + (Math.random() - 0.5) * 2, y + 0.3, z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 8, Math.random() * 3, (Math.random() - 0.5) * 8, 2 + Math.random() * 2, 1.6, c.r, c.g, c.b, 0.55, 3, 1.4, -0.3);
  }
  spark(x, y, z, vx, vz, n = 6) {
    const k = this.q.particles || 1;
    for (let i = 0; i < n * k; i++) this.sparks.add(x, y, z, vx * (0.6 + Math.random() * 0.5) + (Math.random() - 0.5) * 8, 2 + Math.random() * 5, vz * (0.6 + Math.random() * 0.5) + (Math.random() - 0.5) * 8, 0.25 + Math.random() * 0.35);
  }
  flash(x, y, z, col = 0xffa040, size = 6, life = 0.25) { const c = new THREE.Color(col); this.glow.add(x, y, z, 0, 0, 0, size, life, c.r * 3, c.g * 3, c.b * 3, 1, size * 2, 0, 0); }
  debrisBurst(x, y, z, vx, vz, color, n = 8) {
    for (let i = 0; i < n; i++) {
      if (this.debris.length >= 160) this.debris.shift();
      this.debris.push({ x, y: y + 0.6, z, vx: vx * (0.5 + Math.random() * 0.6) + (Math.random() - 0.5) * 9, vy: 3 + Math.random() * 7, vz: vz * (0.5 + Math.random() * 0.6) + (Math.random() - 0.5) * 9, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 18, wy: (Math.random() - 0.5) * 18, t: 0, col: new THREE.Color(color).multiplyScalar(0.7 + Math.random() * 0.5), s: 0.6 + Math.random() * 1.2, gy: y });
    }
  }
  ring(x, y, z, col = 0xb04bff, max = 22, life = 0.7) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y + 0.6, z); this.scene.add(m); this.rings.push({ m, t: 0, max, life });
  }
  explosion(x, y, z) {
    this.flash(x, y + 1, z, 0xff7a20, 16, 0.5);
    for (let i = 0; i < 30; i++) this.glow.add(x, y + 1, z, (Math.random() - 0.5) * 18, Math.random() * 12, (Math.random() - 0.5) * 18, 3, 0.6 + Math.random() * 0.4, 3, 1.2 + Math.random(), 0.2, 1, -2, 2.5, 4);
    for (let i = 0; i < 20; i++) this.smoke.add(x, y + 1, z, (Math.random() - 0.5) * 8, 2 + Math.random() * 5, (Math.random() - 0.5) * 8, 3, 2.5, 0.12, 0.12, 0.12, 0.7, 3, 1, -0.5);
    this.ring(x, y, z, 0xff7a20, 16, 0.6);
    this.spark(x, y + 0.5, z, 0, 0, 30);
  }

  // per-car effects each frame
  car(car, mesh, dt, opts = {}) {
    const u = mesh.userData;
    // nitro flames
    let fl = this.flames.get(mesh);
    const lvl = car.wreck ? 0 : car.nLevel;
    if (!fl && lvl) {
      fl = { cones: [], mats: {} };
      const exh = u.exhausts.length ? u.exhausts : [new THREE.Vector3(0.55, 0.45, -u.dims.L / 2 + 0.1), new THREE.Vector3(-0.55, 0.45, -u.dims.L / 2 + 0.1)];
      for (const e of exh) {
        const g = new THREE.ConeGeometry(u.ev ? 0.09 : 0.11, 1, 12, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
        const m = flameMat(NCOL[1]);
        const c = new THREE.Mesh(g, m); c.position.copy(e); c.frustumCulled = false; c.renderOrder = 5;
        u.body.add(c); fl.cones.push(c);
      }
      this.flames.set(mesh, fl);
    }
    if (fl) {
      for (const c of fl.cones) {
        const m = c.material;
        m.uniforms.uTime.value = this.time;
        const target = lvl ? 1 : 0;
        m.uniforms.uPow.value = lerp(m.uniforms.uPow.value, target, 1 - Math.exp(-14 * dt));
        if (lvl) m.uniforms.uCol.value.set(u.ev ? (lvl === 3 ? 0xb04bff : 0x30e0ff) : NCOL[lvl]);
        const len = (lvl === 3 ? 2.6 : lvl === 2 || lvl === 4 ? 2 : 1.4) * (0.85 + Math.random() * 0.3) * (u.ev ? 1.4 : 1);
        c.scale.set(lvl === 3 ? 1.6 : 1.2, lvl === 3 ? 1.6 : 1.2, Math.max(0.01, len * m.uniforms.uPow.value));
        c.visible = m.uniforms.uPow.value > 0.02;
      }
      if (lvl && Math.random() < 0.35) {
        const e = fl.cones[Math.floor(Math.random() * fl.cones.length)];
        e.getWorldPosition(_v);
        const col = new THREE.Color(u.ev ? 0x30e0ff : NCOL[lvl]);
        this.glow.add(_v.x, _v.y, _v.z, Math.sin(car.va) * car.speed * 0.85, 0.2, Math.cos(car.va) * car.speed * 0.85, lvl === 3 ? 0.8 : 0.55, 0.1, col.r * 1.3, col.g * 1.3, col.b * 1.3, 0.7, -2, 1, 0);
      }
    }
    if (car.wreck) {
      if (Math.random() < dt * 30) this.smoke.add(car.x, car.y + 0.8, car.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 1.8, 1.8, 0.1, 0.1, 0.1, 0.6, 2.5, 0.8, -0.4);
      return;
    }
    // tyre smoke while drifting or braking hard
    const slip = Math.abs(car.slip || 0);
    const smoking = car.ground && (car.drift && slip > 0.18 || car.spin || (car.brakeHeld && car.speed > 25 && !car.drift));
    if (smoking && Math.random() < dt * 60 * (this.q.particles || 1)) {
      const back = -u.dims.L * 0.36, side = (Math.random() < 0.5 ? 1 : -1) * u.dims.W * 0.42;
      _v.set(side, 0.25, back).applyQuaternion(mesh.quaternion).add(mesh.position);
      this.puff(_v.x, _v.y, _v.z, (Math.random() - 0.5) * 2 + Math.sin(car.va) * car.speed * 0.15, 0.6 + Math.random(), (Math.random() - 0.5) * 2 + Math.cos(car.va) * car.speed * 0.15, 1.1, 1.3 + Math.random() * 0.6, car.drift ? 0.42 : 0.3);
    }
    // sparks on walls
    if (car.scrape > 0.2 && Math.random() < dt * 50) {
      const sd = car.wallSide || 1;
      _v.set(-sd * u.dims.W * 0.5, 0.35, (Math.random() - 0.3) * u.dims.L * 0.6).applyQuaternion(mesh.quaternion).add(mesh.position);
      this.spark(_v.x, _v.y, _v.z, Math.sin(car.va) * car.speed * 0.6, Math.cos(car.va) * car.speed * 0.6, 3);
    }
    // skid marks
    if (this.skidMax) {
      const marking = car.ground && (smoking || slip > 0.25);
      const prev = this.skidLast.get(car);
      const wx = u.dims.W * 0.42, back = -u.dims.L * 0.32;
      const pts = [];
      for (const side of [1, -1]) { _v.set(side * wx, 0.04, back).applyQuaternion(mesh.quaternion).add(mesh.position); _v.y = car.surfY + 0.04; pts.push(_v.x, _v.y, _v.z); }
      if (marking && prev) for (let w = 0; w < 2; w++) this.skidQuad(prev[w * 3], prev[w * 3 + 1], prev[w * 3 + 2], pts[w * 3], pts[w * 3 + 1], pts[w * 3 + 2], car.yaw);
      this.skidLast.set(car, marking ? pts : null);
    }
  }
  skidQuad(x0, y0, z0, x1, y1, z1, yaw) {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
    if (l < 0.05 || l > 6) return;
    const nx = -dz / l * 0.15, nz = dx / l * 0.15;
    const i = this.skidI, b = i * 12, p = this.skidPos;
    p[b] = x0 + nx; p[b + 1] = y0; p[b + 2] = z0 + nz; p[b + 3] = x0 - nx; p[b + 4] = y0; p[b + 5] = z0 - nz;
    p[b + 6] = x1 + nx; p[b + 7] = y1; p[b + 8] = z1 + nz; p[b + 9] = x1 - nx; p[b + 10] = y1; p[b + 11] = z1 - nz;
    this.skidI = (i + 1) % this.skidMax; this.skidCount = Math.min(this.skidMax, this.skidCount + 1);
    const g = this.skidMesh.geometry; g.attributes.position.needsUpdate = true; g.setDrawRange(0, this.skidCount * 6);
  }

  update(dt, camera) {
    this.time += dt;
    this.smoke.update(dt); this.glow.update(dt); this.sparks.update(dt);
    // debris
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
    let n = 0;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]; d.t += dt;
      if (d.t > 4) { this.debris.splice(i, 1); continue; }
      d.vy -= 20 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.ry += d.wy * dt;
      if (d.y < d.gy + 0.1) { d.y = d.gy + 0.1; d.vy *= -0.35; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.5; d.wy *= 0.5; }
    }
    for (const d of this.debris) {
      e.set(d.rx, d.ry, 0); q.setFromEuler(e); const k = d.t > 3.5 ? (4 - d.t) * 2 : 1; s.set(d.s * k, d.s * k, d.s * k);
      m4.compose(_v.set(d.x, d.y, d.z), q, s); this.debrisMesh.setMatrixAt(n, m4); this.debrisMesh.setColorAt(n, d.col); n++;
    }
    this.debrisMesh.count = n; this.debrisMesh.instanceMatrix.needsUpdate = true; if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; const k = r.t / r.life;
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); continue; }
      r.m.scale.setScalar(1 + k * r.max); r.m.material.opacity = 1 - k;
    }
    // weather follows the camera
    if (this.weather && camera) {
      const p = this.wp, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      const rain = this.wKind === 'rain';
      const arr = this.weather.geometry.attributes.position.array;
      for (let i = 0; i < this.wN; i++) {
        let y = p[i * 3 + 1] - (rain ? 34 : 2.2) * dt;
        let x = p[i * 3] + (rain ? 2 : Math.sin(this.time + i) * 0.8) * dt, z = p[i * 3 + 2];
        if (y < -12) { y += 45; x = (Math.random() - 0.5) * 70; z = (Math.random() - 0.5) * 70; }
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
        // wrap horizontally around the camera
        const wx = cx + ((((x - cx) % 70) + 105) % 70) - 35, wz = cz + ((((z - cz) % 70) + 105) % 70) - 35;
        if (rain) { arr[i * 6] = wx; arr[i * 6 + 1] = cy + y; arr[i * 6 + 2] = wz; arr[i * 6 + 3] = wx - 0.05; arr[i * 6 + 4] = cy + y + 0.9; arr[i * 6 + 5] = wz; }
        else { arr[i * 3] = wx; arr[i * 3 + 1] = cy + y; arr[i * 3 + 2] = wz; }
      }
      this.weather.geometry.attributes.position.needsUpdate = true;
    }
  }

  removeCar(mesh) { const fl = this.flames.get(mesh); if (fl) { for (const c of fl.cones) { c.parent?.remove(c); c.material.dispose(); c.geometry.dispose(); } this.flames.delete(mesh); } }
  dispose() {
    for (const o of [this.smoke.points, this.glow.points, this.sparks.lines, this.debrisMesh, this.skidMesh, this.weather]) if (o) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    for (const r of this.rings) { this.scene.remove(r.m); r.m.material.dispose(); }
    for (const m of this.flames.keys()) this.removeCar(m);
  }
}
