// What you collect and what marks the way: crystals, edelweiss, the flags of the rest stops
// (easy mode), the summit cross with its beam of light, the round shadow under Murmeli and
// small particle bursts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

function radial(stops, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [k, col] of stops) gr.addColorStop(k, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

class Pool {
  constructor(scene, n, additive, tex) {
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-1e4);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n);
    this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.grav = new Float32Array(n); this.drag = new Float32Array(n);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: tex }, scale: { value: 600 } } });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, color, life, s0, s1, grav = 0, drag = 0) {
    const i = this.next, o = i * 3;
    this.next = (i + 1) % this.n;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.vel[o] = vx; this.vel[o + 1] = vy; this.vel[o + 2] = vz;
    this.col[o] = color.r; this.col[o + 1] = color.g; this.col[o + 2] = color.b;
    this.life[i] = this.max[i] = life;
    this.s0[i] = s0; this.s1[i] = s1;
    this.grav[i] = grav; this.drag[i] = drag;
  }

  update(dt) {
    const P = this.pos, V = this.vel;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const o = i * 3;
      if (this.life[i] <= 0) { this.alpha[i] = 0; this.size[i] = 0; P[o + 1] = -1e4; continue; }
      const k = 1 - this.life[i] / this.max[i], dr = Math.max(0, 1 - this.drag[i] * dt);
      V[o] *= dr; V[o + 1] = V[o + 1] * dr - this.grav[i] * dt; V[o + 2] *= dr;
      P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      this.alpha[i] = (1 - k) * Math.min(1, k * 10 + 0.4);
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = a.color.needsUpdate = true;
  }
}

function flagTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#d52b1e'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#fff'; g.fillRect(26, 12, 12, 40); g.fillRect(12, 26, 40, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const vcol = (geo, color) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

export class Props {
  constructor(scene, Q, level, mats) {
    this.scene = scene;
    this.Q = Q;
    this.level = level;
    this.own = [];
    const own = (x) => { this.own.push(x); return x; };
    // crystals
    const n = Math.max(1, level.gems.length);
    const gemGeo = own(new THREE.OctahedronGeometry(0.26, 0).scale(1, 1.55, 1));
    const gemMat = own(Q.low
      ? new THREE.MeshLambertMaterial({ color: '#5ad8ff', emissive: '#1a7fbf', emissiveIntensity: 0.7 })
      : new THREE.MeshStandardMaterial({ color: '#7ee6ff', emissive: '#1e8fd6', emissiveIntensity: Q.bloom ? 1.5 : 0.6, roughness: 0.12, metalness: 0.1, flatShading: true }));
    this.gems = new THREE.InstancedMesh(gemGeo, gemMat, n);
    this.gems.castShadow = Q.shadows;
    this.gems.frustumCulled = false;
    scene.add(this.gems);
    // edelweiss: eight felted petals, a yellow heart, a green stem; a soft halo makes them findable
    const petals = [];
    for (let k = 0; k < 8; k++) {
      const p = new THREE.SphereGeometry(0.1, 8, 6).scale(0.55, 0.2, 1.05).translate(0, 0, 0.17).rotateX(-0.25).rotateY((k / 8) * Math.PI * 2);
      petals.push(vcol(p, '#f6f6ef'));
    }
    for (let k = 0; k < 5; k++) petals.push(vcol(new THREE.SphereGeometry(0.045, 6, 4).translate(Math.cos(k * 1.3) * 0.04, 0.04, Math.sin(k * 1.3) * 0.04), '#f2c537'));
    petals.push(vcol(new THREE.CylinderGeometry(0.02, 0.025, 0.5, 5).translate(0, -0.26, 0), '#6a8f4a'));
    for (const s of [-1, 1]) petals.push(vcol(new THREE.SphereGeometry(0.06, 6, 4).scale(0.5, 0.2, 1.6).translate(0, -0.3, 0.1 * s).rotateX(0.5 * s), '#8db574'));
    const edelGeo = own(mergeGeometries(petals));
    edelGeo.computeVertexNormals();
    const edelMat = own(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a3a30', emissiveIntensity: 0.4 }));
    this.halo = own(new THREE.SpriteMaterial({ map: own(radial([[0, 'rgba(255,255,240,0.9)'], [0.35, 'rgba(255,250,220,0.35)'], [1, 'rgba(255,255,255,0)']])), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.edels = level.edels.map((e) => {
      const g = new THREE.Group();
      const m = new THREE.Mesh(edelGeo, edelMat);
      m.scale.setScalar(1.5);
      m.castShadow = Q.shadows;
      const h = new THREE.Sprite(this.halo);
      h.scale.setScalar(2.2);
      g.add(h, m);
      g.position.copy(e.p);
      scene.add(g);
      return { g, m, h, e };
    });
    // checkpoint flags
    const ftex = own(flagTex());
    const poleGeo = own(vcol(new THREE.CylinderGeometry(0.06, 0.07, 2.7, 8).translate(0, 1.35, 0), '#e8e2d4'));
    const baseGeo = own(vcol(new THREE.CylinderGeometry(0.32, 0.4, 0.25, 8).translate(0, 0.12, 0), '#8e8880'));
    const poleMat = own(new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.flags = level.cps.map((c) => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, poleMat), base = new THREE.Mesh(baseGeo, poleMat);
      pole.castShadow = Q.shadows;
      const fg = new THREE.PlaneGeometry(0.95, 0.66, 10, 4).translate(0.475, 0, 0);
      const mat = new THREE.MeshLambertMaterial({ map: ftex, side: THREE.DoubleSide, color: '#8a8f99' });
      const flag = new THREE.Mesh(fg, mat);
      flag.position.set(0.06, 0.75, 0);
      flag.castShadow = Q.shadows;
      g.add(pole, base, flag);
      g.position.copy(c.p).add(new THREE.Vector3(Math.cos(c.yaw) * 1.4, 0, Math.sin(c.yaw) * 1.4));
      g.rotation.y = -c.yaw;
      scene.add(g);
      this.own.push(fg, mat);
      return { g, flag, fg, base: Float32Array.from(fg.attributes.position.array), c, up: 0 };
    });
    // the summit cross on a cairn, with a golden glow on the ground
    if (level.goalP) {
      const g = new THREE.Group();
      const wood = (w, h, d, x, y, z) => vcol(new THREE.BoxGeometry(w, h, d).translate(x, y, z), '#7a5232');
      const parts = [wood(0.22, 3.8, 0.22, 0, 2.3, 0), wood(1.7, 0.2, 0.2, 0, 3.25, 0), vcol(new THREE.BoxGeometry(0.26, 0.22, 0.12).translate(0, 1.6, 0.16), '#c9ced4')];
      for (let i = 0; i < 7; i++) {
        const a = i * 2.1, r = i < 5 ? 0.55 : 0.2;
        parts.push(vcol(new THREE.DodecahedronGeometry(0.34 + (i % 3) * 0.06, 0).translate(Math.cos(a) * r, 0.2 + (i < 5 ? 0 : 0.42), Math.sin(a) * r), i % 2 ? '#8e8880' : '#a39d94'));
      }
      const geo = own(mergeGeometries(parts));
      geo.computeVertexNormals();
      const mat = own(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
      const cross = new THREE.Mesh(geo, mat);
      cross.castShadow = Q.shadows;
      g.add(cross);
      const ringMat = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd25a').multiplyScalar(Q.bloom ? 1.8 : 1), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      const ring = new THREE.Mesh(own(new THREE.RingGeometry(1.7, 2.1, 40).rotateX(-Math.PI / 2)), ringMat);
      ring.position.y = 0.05;
      g.add(ring);
      g.position.copy(level.goalP);
      g.rotation.y = -level.goalYaw;
      scene.add(g);
      // a beam of light above the summit: the goal stays in sight from far below
      const bc = document.createElement('canvas');
      bc.width = 4; bc.height = 128;
      const bx = bc.getContext('2d'), bg = bx.createLinearGradient(0, 0, 0, 128);
      bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.55, 'rgba(255,255,255,0.55)'); bg.addColorStop(1, 'rgba(255,255,255,0.95)');
      bx.fillStyle = bg; bx.fillRect(0, 0, 4, 128);
      const beamTex = own(new THREE.CanvasTexture(bc));
      const beamMat = own(new THREE.MeshBasicMaterial({ map: beamTex, color: new THREE.Color('#ffd877').multiplyScalar(Q.bloom ? 1.4 : 1), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      const beam = new THREE.Mesh(own(new THREE.CylinderGeometry(0.9, 1.6, 260, 18, 1, true).translate(0, 133, 0)), beamMat);
      beam.renderOrder = 4;
      beam.frustumCulled = false;
      g.add(beam);
      this.goal = { g, ring, ringMat, beam, beamMat };
    }
    // round shadow under the hero
    const st = own(radial([[0, 'rgba(0,0,0,0.6)'], [0.6, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0)']]));
    this.shadowMat = own(new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.shadow = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), this.shadowMat);
    this.shadow.renderOrder = 3;
    scene.add(this.shadow);
    // particles
    const soft = own(radial([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]));
    this.add = new Pool(scene, Q.particles, true, soft);
    this.norm = new Pool(scene, Math.round(Q.particles * 0.6), false, soft);
    this.own.push(this.add.geo, this.add.mat, this.norm.geo, this.norm.mat);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._e = new THREE.Euler(); this._v = new THREE.Vector3();
    this._ray = {}; this._down = new THREE.Vector3(0, -1, 0); this._o = new THREE.Vector3();
    this.C = { gem: new THREE.Color('#8fe9ff').multiplyScalar(Q.bloom ? 2 : 1.2), gold: new THREE.Color('#ffd95a').multiplyScalar(Q.bloom ? 2 : 1.2), white: new THREE.Color('#ffffff'), dust: new THREE.Color(level.style === 'snow' ? '#f2f6fb' : '#c9b89a'), wind: new THREE.Color('#ffffff') };
  }

  // rest stop flags only mean something in the easy mode
  setRelaxed(on) { for (const f of this.flags) f.g.visible = on; }

  setScale(cam, height) {
    const s = height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    this.add.mat.uniforms.scale.value = s;
    this.norm.mat.uniforms.scale.value = s;
  }

  burst(kind, p) {
    const r = Math.random, C = this.C;
    if (kind === 'gem') for (let i = 0; i < 12; i++) this.add.spawn(p.x, p.y, p.z, (r() - 0.5) * 4, r() * 3 + 1, (r() - 0.5) * 4, C.gem, 0.45 + r() * 0.3, 0.22, 0.02, 6, 2);
    else if (kind === 'edel' || kind === 'goal') for (let i = 0; i < (kind === 'goal' ? 90 : 36); i++) {
      const a = r() * Math.PI * 2, s = 2 + r() * 4;
      const col = kind === 'goal' ? new THREE.Color().setHSL(r(), 0.85, 0.6) : C.gold;
      this.add.spawn(p.x, p.y + (kind === 'goal' ? 1.5 : 0), p.z, Math.cos(a) * s, 3 + r() * 6, Math.sin(a) * s, col, 1 + r() * 0.8, 0.3, 0.06, 7, 1.2);
    }
    else if (kind === 'dust') for (let i = 0; i < 8; i++) { const a = r() * Math.PI * 2; this.norm.spawn(p.x + Math.cos(a) * 0.3, p.y + 0.08, p.z + Math.sin(a) * 0.3, Math.cos(a) * 1.8, 0.4 + r() * 0.6, Math.sin(a) * 1.8, C.dust, 0.45, 0.35, 0.9, 1, 3); }
    else if (kind === 'ring') for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; this.add.spawn(p.x, p.y + 0.3, p.z, Math.cos(a) * 3, -0.5, Math.sin(a) * 3, C.white, 0.35, 0.22, 0.05, 0, 3); }
    else if (kind === 'stomp') for (let i = 0; i < 14; i++) { const a = r() * Math.PI * 2; this.add.spawn(p.x, p.y + 0.4, p.z, Math.cos(a) * 3.5, 2 + r() * 2, Math.sin(a) * 3.5, C.gold, 0.5, 0.25, 0.04, 9, 1.5); }
    else if (kind === 'dash') for (let i = 0; i < 6; i++) this.norm.spawn(p.x + (r() - 0.5) * 0.4, p.y + 0.5 + r() * 0.4, p.z + (r() - 0.5) * 0.4, 0, 0.2, 0, C.white, 0.35, 0.4, 0.8, 0, 2);
  }

  update(dt, time, hero, space) {
    const L = this.level, m = this._m, q = this._q, s = this._s;
    L.gems.forEach((g, i) => {
      if (g.taken) m.makeScale(0, 0, 0);
      else {
        q.setFromEuler(this._e.set(0, time * 2.2 + i * 0.7, 0));
        m.compose(this._v.set(g.p.x, g.p.y + Math.sin(time * 2.6 + i) * 0.08, g.p.z), q, s.set(1, 1, 1));
      }
      this.gems.setMatrixAt(i, m);
    });
    this.gems.instanceMatrix.needsUpdate = true;
    for (const e of this.edels) {
      e.g.visible = !e.e.taken;
      e.m.rotation.y = time * 1.2;
      e.g.position.y = e.e.p.y + Math.sin(time * 2) * 0.1;
      e.h.scale.setScalar(2.1 + Math.sin(time * 3) * 0.25);
    }
    for (const f of this.flags) {
      const want = f.c.active ? 1 : 0;
      f.up += (want - f.up) * Math.min(1, dt * 3);
      f.flag.position.y = 0.75 + f.up * 1.6;
      f.flag.material.color.set(f.c.active ? '#ffffff' : '#8a8f99');
      const p = f.fg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = f.base[i * 3], y = f.base[i * 3 + 1];
        p.setZ(i, Math.sin(x * 5 - time * 6 + y) * 0.07 * x * (0.4 + f.up));
      }
      p.needsUpdate = true;
    }
    if (this.goal) {
      this.goal.beamMat.opacity = 0.38 + Math.sin(time * 1.3) * 0.08;
      this.goal.ring.scale.setScalar(1 + Math.sin(time * 2.5) * 0.06);
      this.goal.ringMat.opacity = 0.4 + Math.sin(time * 2.5) * 0.15;
      if (Math.random() < dt * 8) {
        const a = Math.random() * Math.PI * 2, g = this.goal.g.position;
        this.add.spawn(g.x + Math.cos(a) * 1.9, g.y + 0.2, g.z + Math.sin(a) * 1.9, 0, 1 + Math.random(), 0, this.C.gold, 1.4, 0.18, 0.05, -0.3, 0.5);
      }
    }
    // shadow on the ground below the hero
    const o = this._o.set(hero.pos.x, hero.pos.y + 0.5, hero.pos.z);
    const hit = space.ray(o, this._down, 40, this._ray);
    if (hit) {
      const h = hit.t - 0.5;
      this.shadow.visible = true;
      this.shadow.position.set(o.x, o.y - hit.t + 0.03, o.z);
      const k = Math.max(0.35, 1 - h / 14);
      this.shadow.scale.setScalar(1.15 * k);
      this.shadowMat.opacity = 0.75 * k;
    } else this.shadow.visible = false;
    this.add.update(dt);
    this.norm.update(dt);
  }

  dispose() {
    for (const x of this.own) x.dispose?.();
  }
}
