// Effects: particles, tracers, bullet holes, debris and short light flashes.
import * as THREE from 'three';

const VS = `
  attribute float size; attribute float alpha; attribute vec3 color;
  varying vec3 vColor; varying float vAlpha;
  uniform float scale;
  void main() {
    vColor = color; vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const FS = `
  uniform sampler2D map;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vec4 t = texture2D(map, gl_PointCoord);
    if (t.a * vAlpha < 0.01) discard;
    gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
  }`;

function softTex(inner = 0.0, mid = 0.45) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(inner, 'rgba(255,255,255,1)');
  gr.addColorStop(mid, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function holeTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  gr.addColorStop(0, 'rgba(10,10,12,0.95)'); gr.addColorStop(0.25, 'rgba(20,20,24,0.85)'); gr.addColorStop(0.5, 'rgba(40,40,45,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(25,25,30,0.6)'; g.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2; g.beginPath(); g.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6); g.lineTo(32 + Math.cos(a) * (14 + Math.random() * 10), 32 + Math.sin(a) * (14 + Math.random() * 10)); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function scorchTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 64 + (Math.random() - 0.5) * 40, y = 64 + (Math.random() - 0.5) * 40, r = 18 + Math.random() * 30;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(20,18,16,0.35)'); gr.addColorStop(1, 'rgba(20,18,16,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class Pool {
  constructor(scene, n, additive, tex) {
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-1e4);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.c0 = new Float32Array(n * 3);
    this.c1 = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.next = 0;
    this.live = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: tex }, scale: { value: 600 } },
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 4 : 3;
    scene.add(this.points);
  }

  // c0 -> c1 colour over the life, size s0 -> s1
  spawn(x, y, z, vx, vy, vz, c0, c1, life, s0, s1, grav = 0, drag = 0, a0 = 1) {
    const i = this.next;
    this.next = (i + 1) % this.n;
    const o = i * 3;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.vel[o] = vx; this.vel[o + 1] = vy; this.vel[o + 2] = vz;
    this.c0[o] = c0.r; this.c0[o + 1] = c0.g; this.c0[o + 2] = c0.b;
    this.c1[o] = c1.r; this.c1[o + 1] = c1.g; this.c1[o + 2] = c1.b;
    this.life[i] = this.max[i] = life;
    this.s0[i] = s0; this.s1[i] = s1;
    this.a0[i] = a0;
    this.grav[i] = grav; this.drag[i] = drag;
  }

  update(dt) {
    const P = this.pos, V = this.vel, C = this.col;
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const o = i * 3;
      if (this.life[i] <= 0) { this.alpha[i] = 0; this.size[i] = 0; P[o + 1] = -1e4; continue; }
      live++;
      const k = 1 - this.life[i] / this.max[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      V[o] *= dr; V[o + 1] = V[o + 1] * dr - this.grav[i] * dt; V[o + 2] *= dr;
      P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
      if (P[o + 1] < 0.02 && V[o + 1] < 0) { P[o + 1] = 0.02; V[o + 1] *= -0.3; V[o] *= 0.6; V[o + 2] *= 0.6; }
      C[o] = this.c0[o] + (this.c1[o] - this.c0[o]) * k;
      C[o + 1] = this.c0[o + 1] + (this.c1[o + 1] - this.c0[o + 1]) * k;
      C[o + 2] = this.c0[o + 2] + (this.c1[o + 2] - this.c0[o + 2]) * k;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      this.alpha[i] = this.a0[i] * (1 - k) * Math.min(1, k * 12 + 0.3);
    }
    this.live = live;
    const a = this.geo.attributes;
    a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
  }
}

const col = (h) => new THREE.Color(h);
const C = {
  spark: col('#ffd27a'), sparkEnd: col('#ff5a1a'), fire: col('#ffb347'), fireEnd: col('#a8250a'),
  smoke: col('#5b5f66'), smokeEnd: col('#9aa0a8'), dust: col('#a9aaa6'), dustEnd: col('#c9cac6'),
  snow: col('#f4f8fc'), snowEnd: col('#ffffff'), wood: col('#8a6239'), woodEnd: col('#6d4c2b'),
  plasma: col('#ff6a3a'), plasmaEnd: col('#ff2410'), blue: col('#9fd8ff'), blueEnd: col('#3a7bff'),
  muzzle: col('#ffcf8a'), muzzleEnd: col('#ff7a2a'),
};

export class Fx {
  constructor(scene, Q) {
    this.scene = scene;
    this.Q = Q;
    const soft = softTex(), hard = softTex(0.15, 0.35);
    const hdr = Q.bloom ? 2.2 : 1;
    this.hdr = hdr;
    this.add = new Pool(scene, Q.particles, true, hard);
    this.norm = new Pool(scene, Math.round(Q.particles * 0.6), false, soft);
    // light pool: fixed count, so materials never recompile
    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight('#ffb070', 0, 14, 2);
      l.position.set(0, -100, 0);
      scene.add(l);
      this.lights.push({ l, t: 0, max: 0, peak: 0 });
    }
    // tracers
    this.tracers = [];
    const tg = new THREE.BoxGeometry(0.018, 0.018, 1).translate(0, 0, 0.5); // +z: lookAt points it at the target
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe2a8').multiplyScalar(hdr), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.tracers.push({ m, t: 0 });
    }
    this.tn = 0;
    // thick beams that linger: the rail gun's trail
    this.beams = [];
    const bg = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.beams.push({ m, t: 0, max: 0, w: 0 });
    }
    this.bn = 0;
    // bullet holes and scorch marks
    const decal = (n, size, tex) => {
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n);
      const z = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < n; i++) im.setMatrixAt(i, z);
      im.frustumCulled = false;
      im.renderOrder = 2;
      scene.add(im);
      return { im, n, next: 0 };
    };
    this.holes = decal(Q.low ? 60 : 140, 0.16, holeTex());
    this.scorch = decal(24, 4.4, scorchTex());
    // debris
    const dn = 140;
    this.debris = { n: dn, next: 0, items: [] };
    const dm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), Q.low ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.5 }), dn);
    dm.castShadow = Q.shadows;
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < dn; i++) { dm.setMatrixAt(i, z); dm.setColorAt(i, new THREE.Color('#888')); this.debris.items.push({ life: 0 }); }
    dm.frustumCulled = false;
    scene.add(dm);
    this.debris.mesh = dm;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._n = new THREE.Vector3(); this._e = new THREE.Euler();
  }

  setScale(cam, height) {
    const s = height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    this.add.mat.uniforms.scale.value = s;
    this.norm.mat.uniforms.scale.value = s;
  }

  flash(pos, color, peak, dur, dist = 14) {
    let best = this.lights[1];
    for (let i = 1; i < this.lights.length; i++) if (this.lights[i].t <= 0) { best = this.lights[i]; break; }
    best.l.position.copy(pos);
    best.l.color.set(color);
    best.l.distance = dist;
    best.t = best.max = dur;
    best.peak = peak;
  }

  muzzle(pos, color = '#ffb070', peak = 6) {
    const L = this.lights[0];
    L.l.position.copy(pos);
    L.l.color.set(color);
    L.l.distance = 9;
    L.t = L.max = 0.05;
    L.peak = peak;
  }

  tracer(from, to) {
    const t = this.tracers[this.tn];
    this.tn = (this.tn + 1) % this.tracers.length;
    const len = from.distanceTo(to);
    if (len < 1.5) return;
    t.m.position.copy(from);
    t.m.lookAt(to);
    t.m.scale.set(1, 1, Math.min(len, 60));
    t.m.visible = true;
    t.t = 0.06;
  }

  beam(from, to, color = '#7fd4ff', dur = 0.45, width = 0.05) {
    const b = this.beams[this.bn];
    this.bn = (this.bn + 1) % this.beams.length;
    const len = from.distanceTo(to);
    if (len < 0.5) return;
    b.m.position.copy(from);
    b.m.lookAt(to);
    b.m.scale.set(width, width, len);
    b.m.material.color.set(color).multiplyScalar(this.hdr * 1.4);
    b.m.visible = true;
    b.t = b.max = dur;
    b.w = width;
    // a spiral of sparks along the first part of the beam
    const c = new THREE.Color(color).multiplyScalar(this.hdr * 1.6), n = Math.min(40, Math.floor(len * 1.2));
    const dx = (to.x - from.x) / len, dy = (to.y - from.y) / len, dz = (to.z - from.z) / len;
    for (let k = 0; k < n; k++) {
      const t = (k / n) * Math.min(len, 34), a = t * 2.2;
      this.add.spawn(from.x + dx * t + Math.cos(a) * 0.06, from.y + dy * t + Math.sin(a) * 0.06, from.z + dz * t, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4 + 0.2, (Math.random() - 0.5) * 0.4, c, C.blueEnd, 0.35 + Math.random() * 0.3, 0.07, 0.01, 0, 1.5);
    }
  }

  // powdery snow thrown up (landing capsule, charging snowcat)
  dust(p, n = 20, r = 2, up = 2) {
    const N = this.norm;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, s = r * (0.5 + Math.random());
      N.spawn(p.x + Math.cos(a) * 0.3, p.y + 0.1, p.z + Math.sin(a) * 0.3, Math.cos(a) * s, up * (0.4 + Math.random()), Math.sin(a) * s, C.snow, C.snowEnd, 0.8 + Math.random() * 0.6, 0.5, 1.6 + r * 0.25, 1.2, 1.8, 0.5);
    }
  }

  sparks(p, n = 8, color = null) {
    const c = color ? new THREE.Color(color).multiplyScalar(this.hdr * 1.5) : C.spark.clone().multiplyScalar(this.hdr * 1.4);
    for (let k = 0; k < n; k++) this.add.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6, c, C.sparkEnd, 0.2 + Math.random() * 0.25, 0.08, 0.02, 12, 1);
  }

  // a small flame and smoke from a burning wreck
  burn(p, size = 1) {
    const r = Math.random;
    if (r() < 0.7) this.add.spawn(p.x + (r() - 0.5) * 0.4 * size, p.y, p.z + (r() - 0.5) * 0.4 * size, 0, 1.2 + r(), 0, C.fire.clone().multiplyScalar(this.hdr * 1.3), C.fireEnd, 0.35 + r() * 0.3, 0.35 * size, 0.1, -1.5, 1);
    this.smoke(p, size);
  }

  smoke(p, size = 1) {
    const r = Math.random;
    this.norm.spawn(p.x + (r() - 0.5) * 0.3, p.y + 0.2, p.z + (r() - 0.5) * 0.3, (r() - 0.5) * 0.3 + 0.25, 0.9 + r() * 0.6, (r() - 0.5) * 0.3, C.smoke, C.smokeEnd, 2 + r() * 1.5, 0.35 * size, 2.2 * size, -0.3, 0.6, 0.45);
  }

  // coloured flare smoke (the supply drop's marker)
  flare(p, color) {
    const r = Math.random, c = new THREE.Color(color);
    this.norm.spawn(p.x + (r() - 0.5) * 0.2, p.y, p.z + (r() - 0.5) * 0.2, (r() - 0.5) * 0.5 + 0.35, 1.6 + r(), (r() - 0.5) * 0.5, c, c.clone().lerp(C.smokeEnd, 0.6), 2.4 + r(), 0.3, 2.4, -0.2, 0.5, 0.6);
  }

  hole(p, n) {
    const H = this.holes, i = H.next;
    H.next = (i + 1) % H.n;
    this._n.set(n.x, n.y, n.z);
    this._q.setFromUnitVectors(this._v.set(0, 0, 1), this._n);
    this._e.set(0, 0, Math.random() * Math.PI * 2);
    this._q.multiply(new THREE.Quaternion().setFromEuler(this._e));
    const s = 0.7 + Math.random() * 0.6;
    this._m.compose(this._v.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012), this._q, this._s.set(s, s, s));
    H.im.setMatrixAt(i, this._m);
    H.im.instanceMatrix.needsUpdate = true;
  }

  scorchAt(p) {
    const S = this.scorch, i = S.next;
    S.next = (i + 1) % S.n;
    this._q.setFromEuler(this._e.set(-Math.PI / 2, 0, Math.random() * 6.28));
    const s = 0.8 + Math.random() * 0.5;
    this._m.compose(this._v.set(p.x, p.y + 0.02, p.z), this._q, this._s.set(s, s, s));
    S.im.setMatrixAt(i, this._m);
    S.im.instanceMatrix.needsUpdate = true;
  }

  // burst of particles at a hit: mat decides the look
  impact(p, n, mat) {
    const A = this.add, N = this.norm, r = Math.random, h = this.hdr;
    if (mat === 'robot') {
      for (let k = 0; k < 9; k++) A.spawn(p.x, p.y, p.z, n.x * 3 + (r() - 0.5) * 7, n.y * 3 + r() * 5, n.z * 3 + (r() - 0.5) * 7, C.spark.clone().multiplyScalar(h * 1.4), C.sparkEnd, 0.25 + r() * 0.2, 0.09, 0.02, 14, 1);
      return;
    }
    if (mat === 'snow') {
      for (let k = 0; k < 6; k++) N.spawn(p.x, p.y + 0.05, p.z, (r() - 0.5) * 1.6 + n.x, 1 + r() * 1.8, (r() - 0.5) * 1.6 + n.z, C.snow, C.snowEnd, 0.6 + r() * 0.4, 0.25, 0.9, 3, 2, 0.8);
      return;
    }
    const wood = mat === 'wood';
    for (let k = 0; k < 4; k++) N.spawn(p.x, p.y, p.z, n.x * 1.5 + (r() - 0.5), n.y * 1.5 + r() * 0.8, n.z * 1.5 + (r() - 0.5), wood ? C.wood : C.dust, wood ? C.woodEnd : C.dustEnd, 0.5 + r() * 0.4, 0.15, 0.7, 1, 2.5, 0.75);
    if (!wood) for (let k = 0; k < 4; k++) A.spawn(p.x, p.y, p.z, n.x * 4 + (r() - 0.5) * 5, n.y * 4 + r() * 3, n.z * 4 + (r() - 0.5) * 5, C.spark.clone().multiplyScalar(h), C.sparkEnd, 0.15 + r() * 0.12, 0.06, 0.02, 12, 1);
    this.hole(p, n);
  }

  muzzleSmoke(p, d) {
    for (let k = 0; k < 2; k++) this.norm.spawn(p.x, p.y, p.z, d.x * 1.2 + (Math.random() - 0.5) * 0.4, d.y * 1.2 + 0.5, d.z * 1.2 + (Math.random() - 0.5) * 0.4, C.smoke, C.smokeEnd, 0.5, 0.08, 0.5, -0.5, 2.5, 0.25);
  }

  // plasma bolt fizzles on a wall
  fizzle(p, color) {
    const c = new THREE.Color(color).multiplyScalar(this.hdr * 1.5);
    for (let k = 0; k < 10; k++) this.add.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5, c, C.plasmaEnd, 0.3, 0.14, 0.03, 8, 2);
  }

  trail(p, color, size = 0.22) {
    this.add.spawn(p.x, p.y, p.z, 0, 0, 0, new THREE.Color(color).multiplyScalar(this.hdr), C.plasmaEnd, 0.12, size, 0.02);
  }

  smokeTrail(p) {
    this.norm.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 0.4, 0.4, (Math.random() - 0.5) * 0.4, C.smoke, C.smokeEnd, 0.9, 0.25, 1.1, -0.4, 1.5, 0.55);
  }

  explosion(p, size = 1, onGround = true) {
    const A = this.add, N = this.norm, r = Math.random, h = this.hdr;
    const fire = C.fire.clone().multiplyScalar(h * 1.6);
    for (let k = 0; k < 34 * size; k++) {
      const a = r() * Math.PI * 2, u = r() * 2 - 1, s = (2 + r() * 6) * size, q = Math.sqrt(1 - u * u);
      A.spawn(p.x, p.y + 0.3, p.z, Math.cos(a) * q * s, Math.abs(u) * s + 1.5, Math.sin(a) * q * s, fire, C.fireEnd, 0.35 + r() * 0.35, 0.9 * size, 2.4 * size, -1, 3.5);
    }
    for (let k = 0; k < 22 * size; k++) {
      const a = r() * Math.PI * 2, s = (0.6 + r() * 2.5) * size;
      N.spawn(p.x + (r() - 0.5), p.y + 0.4 + r(), p.z + (r() - 0.5), Math.cos(a) * s, 1 + r() * 2.5, Math.sin(a) * s, C.smoke, C.smokeEnd, 1.6 + r() * 1.4, 1.2 * size, 4.2 * size, -0.6, 1.2, 0.7);
    }
    for (let k = 0; k < 26 * size; k++) {
      const a = r() * Math.PI * 2, u = r(), s = (8 + r() * 14) * size;
      A.spawn(p.x, p.y + 0.3, p.z, Math.cos(a) * s * (1 - u * 0.5), u * s * 0.8 + 2, Math.sin(a) * s * (1 - u * 0.5), C.spark.clone().multiplyScalar(h * 1.5), C.sparkEnd, 0.5 + r() * 0.6, 0.12, 0.03, 16, 0.6);
    }
    this.flash(p, '#ffa258', 30 * size, 0.35 + size * 0.15, 18 + size * 8);
    if (onGround) this.scorchAt(p);
  }

  // pieces of a destroyed robot
  debrisBurst(p, color, n, power = 6, size = 0.18) {
    const D = this.debris, c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = D.next;
      D.next = (i + 1) % D.n;
      const it = D.items[i];
      const a = Math.random() * Math.PI * 2;
      it.p = { x: p.x + (Math.random() - 0.5) * 0.5, y: p.y + Math.random() * 0.5, z: p.z + (Math.random() - 0.5) * 0.5 };
      it.v = { x: Math.cos(a) * power * (0.4 + Math.random()), y: power * (0.5 + Math.random()), z: Math.sin(a) * power * (0.4 + Math.random()) };
      it.r = { x: Math.random() * 6, y: Math.random() * 6, z: Math.random() * 6 };
      it.w = { x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 14, z: (Math.random() - 0.5) * 14 };
      it.s = { x: size * (0.5 + Math.random()), y: size * (0.4 + Math.random() * 0.8), z: size * (0.5 + Math.random()) };
      it.life = 4 + Math.random() * 2;
      D.mesh.setColorAt(i, Math.random() < 0.3 ? new THREE.Color('#2a2d33') : c);
    }
    if (D.mesh.instanceColor) D.mesh.instanceColor.needsUpdate = true;
  }

  update(dt, world) {
    this.add.update(dt);
    this.norm.update(dt);
    for (const L of this.lights) {
      if (L.t > 0) { L.t -= dt; L.l.intensity = L.peak * Math.max(0, L.t / L.max); }
      else if (L.l.intensity) L.l.intensity = 0;
    }
    for (const t of this.tracers) {
      if (t.t > 0) { t.t -= dt; t.m.material.opacity = Math.max(0, t.t / 0.06) * 0.9; if (t.t <= 0) t.m.visible = false; }
    }
    for (const b of this.beams) {
      if (b.t <= 0) continue;
      b.t -= dt;
      const k = Math.max(0, b.t / b.max);
      b.m.material.opacity = k * 0.9;
      b.m.scale.x = b.m.scale.y = b.w * (0.4 + k * 0.6);
      if (b.t <= 0) b.m.visible = false;
    }
    const D = this.debris;
    let dirty = false;
    for (let i = 0; i < D.n; i++) {
      const it = D.items[i];
      if (it.life <= 0) continue;
      dirty = true;
      it.life -= dt;
      it.v.y -= 18 * dt;
      it.p.x += it.v.x * dt; it.p.y += it.v.y * dt; it.p.z += it.v.z * dt;
      // bounce on whatever is below
      if (it.v.y < 0) {
        const c = world.overlap(it.p.x - 0.05, it.p.y - 0.05, it.p.z - 0.05, it.p.x + 0.05, it.p.y, it.p.z + 0.05);
        if (c && c.max[1] - it.p.y < 0.6) {
          it.p.y = c.max[1] + 0.05;
          it.v.y *= -0.35; it.v.x *= 0.6; it.v.z *= 0.6;
          it.w.x *= 0.6; it.w.y *= 0.6; it.w.z *= 0.6;
        }
      }
      it.r.x += it.w.x * dt; it.r.y += it.w.y * dt; it.r.z += it.w.z * dt;
      const k = it.life < 0.6 ? Math.max(0, it.life / 0.6) : 1;
      this._q.setFromEuler(this._e.set(it.r.x, it.r.y, it.r.z));
      this._m.compose(this._v.set(it.p.x, it.p.y, it.p.z), this._q, this._s.set(it.s.x * k, it.s.y * k, it.s.z * k));
      D.mesh.setMatrixAt(i, this._m);
      if (it.life <= 0) D.mesh.setMatrixAt(i, this._m.makeScale(0, 0, 0));
    }
    if (dirty) D.mesh.instanceMatrix.needsUpdate = true;
  }
}
