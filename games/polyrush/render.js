import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THEMES } from './themes.js';
import { makeTextures, bannerTexture } from './textures.js';
import { buildCar } from './car.js';
import { obstacleParts, obstacleFrame } from './obstacles.js';
import { WT } from './builder.js';
import { SURF, SURF_NAMES, mulberry, clamp, smoothstep } from './common.js';

export const QUALITY = {
  low: {
    label: 'Niedrig', desc: 'Keine Schatten, einfache Beleuchtung, reduzierte Auflösung. Für ältere Laptops und schwache Grafik.',
    pr: 0.8, maxPr: 1, aa: false, shadows: false, mat: 'lambert', post: false, sky: 'gradient', env: false,
    decor: 70, terrain: 48, clouds: 0, particles: 0, aniso: 1, stars: 500, fog: 0.55,
  },
  medium: {
    label: 'Mittel', desc: 'Echtzeit-Schatten, physikalische Materialien, Partikel und Wolken. Für die meisten Geräte.',
    pr: 1, maxPr: 1.25, aa: true, shadows: true, shadowSize: 1024, shadowRange: 60, mat: 'standard', post: false, sky: 'gradient', env: false,
    decor: 260, terrain: 96, clouds: 10, particles: 260, aniso: 4, stars: 1400, fog: 0.8,
  },
  ultra: {
    label: 'Ultra', desc: 'Volumetrischer Himmel, Spiegelungen, weiche 4K-Schatten, Bloom, Bewegungsunschärfe und Farbkorrektur.',
    pr: 1, maxPr: 2, aa: false, msaa: 4, shadows: true, shadowSize: 4096, shadowRange: 90, soft: true, mat: 'physical', post: true, sky: 'shader', env: true,
    decor: 700, terrain: 170, clouds: 26, particles: 700, aniso: 8, stars: 2600, fog: 1,
  },
};

const SpeedFX = {
  uniforms: { tDiffuse: { value: null }, uSpeed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSpeed; varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5;
      float d = length(c);
      float s = uSpeed * 0.07 * smoothstep(0.1, 0.75, d);
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 10; i++) {
        float t = float(i) / 9.0;
        float w = 1.0 - 0.6 * t;
        col += texture2D(tDiffuse, vUv - c * s * t).rgb * w;
        tot += w;
      }
      col /= tot;
      float ca = (0.002 + uSpeed * 0.005) * d;
      col.r = mix(col.r, texture2D(tDiffuse, vUv - c * ca).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, vUv + c * ca).b, 0.6);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.12);
      col = (col - 0.5) * 1.04 + 0.5;
      col *= 1.0 - 0.4 * smoothstep(0.38, 0.9, d);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

const SKY_VS = 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FS = `
  uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol;
  uniform float night; uniform float time; uniform float clouds;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(hor, top, pow(smoothstep(-0.02, 0.65, h), 0.75));
    col = mix(col, hor * 0.8, smoothstep(0.0, -0.25, h));
    float s = max(dot(d, sunDir), 0.0);
    col += sunCol * (pow(s, 900.0) * 5.0 + pow(s, 16.0) * 0.3 + pow(s, 3.0) * 0.06) * (1.0 - night * 0.75);
    if (clouds > 0.0 && h > 0.0) {
      vec2 uv = d.xz / (h + 0.12) * 1.3 + vec2(time * 0.006, time * 0.003);
      float c = fbm(uv * 1.5);
      c = smoothstep(0.52, 0.86, c) * smoothstep(0.0, 0.22, h) * clouds;
      vec3 cc = mix(vec3(1.0), sunCol, 0.3) * (0.8 + 0.4 * s) * (1.0 - night * 0.8);
      col = mix(col, cc, c * 0.85);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1 + 5.2, z * 2.1 + 1.3) * 0.28 + vnoise(x * 4.3 + 9.1, z * 4.3 + 3.7) * 0.12;

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _s = new THREE.Vector3(), _col = new THREE.Color();

function basisFromArrays(X, Y, Z, out) {
  _m4.makeBasis(_v.fromArray(X), _v2.fromArray(Y), _v3.fromArray(Z));
  return out.setFromRotationMatrix(_m4);
}

class Particles {
  constructor(scene, n) {
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-1e5);
    this.col = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = g;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    const sprite = new THREE.CanvasTexture(c);
    const mat = new THREE.PointsMaterial({ size: 0.6, map: sprite, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mat.userData.ownMap = true;
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, c, life, grav = 0) {
    const i = this.next;
    this.next = (i + 1) % this.n;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.base.set([c.r, c.g, c.b], i * 3);
    this.life[i] = this.max[i] = life;
    this.grav[i] = grav;
  }
  update(dt) {
    const P = this.pos, V = this.vel, C = this.col, B = this.base;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const o = i * 3;
      if (this.life[i] <= 0) { P[o + 1] = -1e5; C[o] = C[o + 1] = C[o + 2] = 0; continue; }
      V[o + 1] -= this.grav[i] * dt;
      P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
      const k = this.life[i] / this.max[i];
      C[o] = B[o] * k; C[o + 1] = B[o + 1] * k; C[o + 2] = B[o + 2] * k;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

// Tyre marks: a ring buffer of quads laid behind the rear wheels while the car slides.
class SkidMarks {
  constructor(scene, n = 1400) {
    this.n = n;
    this.pos = new Float32Array(n * 6 * 3);
    this.col = new Float32Array(n * 6 * 4);
    this.next = 0;
    this.prev = [null, null];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.geo = g;
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: true });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.dirty = false;
  }
  cut() { this.prev[0] = this.prev[1] = null; }
  // w: wheel index, p: contact point, r: right vector, k: intensity 0..1, c: Color
  add(w, p, r, k, c) {
    const pr = this.prev[w];
    const half = 0.17;
    if (pr && pr.p.distanceToSquared(p) > 0.04) {
      if (pr.p.distanceToSquared(p) < 16) {
        const i = this.next;
        this.next = (i + 1) % this.n;
        const a0 = [pr.p.x - pr.r.x * half, pr.p.y - pr.r.y * half, pr.p.z - pr.r.z * half];
        const a1 = [pr.p.x + pr.r.x * half, pr.p.y + pr.r.y * half, pr.p.z + pr.r.z * half];
        const b0 = [p.x - r.x * half, p.y - r.y * half, p.z - r.z * half];
        const b1 = [p.x + r.x * half, p.y + r.y * half, p.z + r.z * half];
        this.pos.set([...a0, ...a1, ...b1, ...a0, ...b1, ...b0], i * 18);
        const q = [c.r, c.g, c.b, pr.k], e = [c.r, c.g, c.b, k];
        this.col.set([...q, ...q, ...e, ...q, ...e, ...e], i * 24);
        this.dirty = true;
      }
      pr.p.copy(p); pr.r.copy(r); pr.k = k;
    } else if (!pr) {
      this.prev[w] = { p: p.clone(), r: r.clone(), k };
    }
  }
  clear() { this.pos.fill(0); this.dirty = true; this.cut(); }
  flush() {
    if (!this.dirty) return;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.dirty = false;
  }
}

export class View {
  constructor(container) {
    this.container = container;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.25, 9000);
    this.scene = null;
    this.renderer = null;
    this.time = 0;
    this.carQ = new THREE.Quaternion();
    this.camF = new THREE.Vector3(0, 0, -1);
    this.camU = new THREE.Vector3(0, 1, 0);
    this.camPos = new THREE.Vector3();
    this.shake = 0;
    // the game sits in a frame on the site: follow the frame, not only the window
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
  }

  dispose() {
    this.ro?.disconnect();
    this.disposeScene();
    this.composer = null;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
  }

  setQuality(name) {
    this.qname = name;
    this.Q = QUALITY[name] || QUALITY.medium;
    const Q = this.Q;
    if (this.renderer) {
      this.disposeScene();
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.composer = null;
    }
    const r = new THREE.WebGLRenderer({ antialias: Q.aa, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.maxPr) * Q.pr);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = Q.shadows;
    r.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.container.appendChild(r.domElement);
    this.renderer = r;
    this.tex = null;
    this.resize();
  }

  resize() {
    if (!this.renderer) return;
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloom?.setSize(w / 2, h / 2);
    }
  }

  setupPost() {
    const r = this.renderer, Q = this.Q;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: Q.msaa || 0 });
    const c = new EffectComposer(r, rt);
    c.setPixelRatio(r.getPixelRatio());
    c.addPass(new RenderPass(this.scene, this.camera));
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), this.theme.night ? 0.8 : 0.35, 0.5, this.theme.night ? 0.55 : 1.0);
    c.addPass(this.bloom);
    this.fx = new ShaderPass(SpeedFX);
    c.addPass(this.fx);
    c.addPass(new OutputPass());
    c.setSize(w, h);
    this.composer = c;
  }

  mat(p, std = {}) {
    if (this.Q.mat === 'lambert') return new THREE.MeshLambertMaterial(p);
    return new THREE.MeshStandardMaterial({ ...p, ...std });
  }

  carMat(kind, color) {
    const Q = this.Q, hdr = Q.post ? 1 : 0;
    switch (kind) {
      case 'paint':
        if (Q.mat === 'physical') return new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1 });
        return this.mat({ color }, { roughness: 0.42, metalness: 0.2 });
      case 'dark': return this.mat({ color: '#1c2029' }, { roughness: 0.7 });
      case 'stripe': return this.mat({ color: '#f7f8fa' }, { roughness: 0.45 });
      case 'glass': return this.mat({ color: '#121a2c' }, { roughness: 0.08, metalness: 0.7 });
      case 'tire': return this.mat({ color: '#15171c' }, { roughness: 0.95 });
      case 'rim': return this.mat({ color: '#c9ced8' }, { roughness: 0.3, metalness: 0.85 });
      case 'tail': return new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2438').multiplyScalar(1 + hdr * 3) });
      case 'head': return new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d6').multiplyScalar(1 + hdr * 2) });
      case 'flame':
        return new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a1c').multiplyScalar(1 + hdr * 3), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    }
    return this.mat({ color: '#ff00ff' });
  }

  disposeScene() {
    if (!this.scene) return;
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const m = o.material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { if (x.userData.ownMap) x.map?.dispose(); x.dispose(); });
    });
    this.envRT?.dispose();
    this.envRT = null;
    this.scene = null;
  }

  // Build the whole world for a track.
  setTrack(track, carColor) {
    this.disposeScene();
    const theme = (this.theme = THEMES[track.def.theme] || THEMES.meadow);
    const Q = this.Q;
    if (!this.tex || this.texNight !== !!theme.night) {
      this.tex = makeTextures(Q.aniso, !!theme.night);
      this.texNight = !!theme.night;
    }
    this.track = track;
    const scene = (this.scene = new THREE.Scene());
    const b = track.bounds;
    this.center = new THREE.Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
    this.extent = Math.max(b.maxX - b.minX, b.maxZ - b.minZ, 200);
    const fogFar = (900 + this.extent) * Q.fog;
    scene.fog = new THREE.Fog(theme.fog, fogFar * 0.25, fogFar);
    this.renderer.toneMappingExposure = theme.exposure;

    this.buildSky(theme);
    this.buildLights(theme);
    const heightAt = this.buildTerrain(track, theme);
    this.buildDecor(track, theme, heightAt);
    this.buildTrackMeshes(track, theme);
    this.buildPillars(track, theme);
    this.buildGates(track);
    this.buildObstacles(track);

    this.car = buildCar((k, c) => this.carMat(k, c), carColor, { shadow: Q.shadows });
    scene.add(this.car.group);
    this.ghosts = ['#5fd4ff', '#ffcf3a'].map((c) => {
      const gm = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, depthWrite: false });
      const g = buildCar(() => gm, c, { ghost: true });
      g.group.visible = false;
      g.group.renderOrder = 2;
      scene.add(g.group);
      return g;
    });
    this.particles = Q.particles ? new Particles(scene, Q.particles) : null;
    this.skids = new SkidMarks(scene, Q.particles ? 1600 : 700);
    this.buildTvCams(track);
    // marker for the workshop: where the next piece goes
    const bm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcc29').multiplyScalar(Q.post ? 2 : 1), transparent: true, opacity: 0.85, depthWrite: false });
    this.beacon = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 40), bm);
    ring.rotation.x = Math.PI / 2;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 14, 6, 1, true).translate(0, 7, 0), new THREE.MeshBasicMaterial({ color: '#ffcc29', transparent: true, opacity: 0.35, depthWrite: false }));
    this.beacon.add(ring, beam);
    this.beacon.visible = false;
    scene.add(this.beacon);
    this.marks = new THREE.Group();
    scene.add(this.marks);
    if (Q.env) {
      scene.traverse((o) => {
        const m = o.material;
        if (m && m.isMeshStandardMaterial) m.envMapIntensity = m.isMeshPhysicalMaterial ? 0.8 : 0.45;
      });
    }
    this.composer = null;
    if (Q.post) this.setupPost();
    this.snapCamera = true;
  }

  setCarColor(c) {
    this.car?.paint.color.set(c);
  }

  buildSky(theme) {
    const scene = this.scene, Q = this.Q;
    const sunDir = (this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - theme.sun.elev), THREE.MathUtils.degToRad(theme.sun.azim)));
    const makeSky = () => {
      const m = new THREE.ShaderMaterial({
        vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: {
          top: { value: new THREE.Color(theme.skyTop) }, hor: { value: new THREE.Color(theme.skyHorizon) },
          sunDir: { value: sunDir }, sunCol: { value: new THREE.Color(theme.sun.color) }, night: { value: theme.night ? 1 : 0 },
          time: { value: 0 }, clouds: { value: Q.sky === 'shader' ? (theme.night ? 0.5 : 1) : 0 },
        },
      });
      return new THREE.Mesh(new THREE.SphereGeometry(3500, 32, 16), m);
    };
    this.skyMesh = makeSky();
    scene.add(this.skyMesh);
    if (Q.env) {
      const envScene = new THREE.Scene();
      envScene.add(makeSky());
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pm.fromScene(envScene, 0.02, 1, 5000);
      pm.dispose();
      envScene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      scene.environment = this.envRT.texture;
    }
    if (theme.night) {
      const n = Q.stars, rnd = mulberry(99);
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        _v.set(rnd() * 2 - 1, rnd() * 0.9 + 0.08, rnd() * 2 - 1).normalize().multiplyScalar(3000);
        pos.set([_v.x, _v.y, _v.z], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: Q.post ? '#cfd8ff' : '#aab4e8', size: 2.2, sizeAttenuation: false, fog: false }));
      this.skyMesh.add(stars);
    }
  }

  buildLights(theme) {
    const Q = this.Q, k = Q.env ? 0.85 : 1;
    const hemi = new THREE.HemisphereLight(theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity * (Q.env ? 0.55 : 1));
    this.scene.add(hemi);
    const sun = (this.sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity * k));
    if (Q.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
      const r = Q.shadowRange, cam = sun.shadow.camera;
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 1; cam.far = 500;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.05;
    }
    this.scene.add(sun);
    this.scene.add(sun.target);
  }

  // Low-poly terrain far below the track; hills only rise away from the road.
  buildTerrain(track, theme) {
    const Q = this.Q, rnd = mulberry(track.seed * 31 + 7);
    const size = this.extent + 2000, cx = this.center.x, cz = this.center.z, g0 = track.groundY;
    const N = 72, cell = size / N, df = new Float32Array(N * N);
    const pts = track.samples.filter((_, i) => i % 3 === 0).map((s) => [s.p[0], s.p[2]]);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = cx - size / 2 + (i + 0.5) * cell, z = cz - size / 2 + (j + 0.5) * cell;
      let best = Infinity;
      for (const p of pts) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) best = d; }
      df[j * N + i] = Math.sqrt(best);
    }
    const dist = (x, z) => {
      const fx = clamp((x - (cx - size / 2)) / cell - 0.5, 0, N - 1.001), fz = clamp((z - (cz - size / 2)) / cell - 0.5, 0, N - 1.001);
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const a = df[j * N + i], b = df[j * N + i + 1], c = df[(j + 1) * N + i], d = df[(j + 1) * N + i + 1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const H = theme.hills;
    const heightAt = (x, z) => {
      const m = smoothstep(70, 380, dist(x, z));
      return g0 + (fbm(x * 0.0032, z * 0.0032) * 0.5 + 0.5) * H * m + fbm(x * 0.03, z * 0.03) * 2.2;
    };
    this.distAt = dist;
    const geo0 = new THREE.PlaneGeometry(size, size, Q.terrain, Q.terrain);
    geo0.rotateX(-Math.PI / 2);
    geo0.translate(cx, 0, cz);
    const pos = geo0.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    const geo = geo0.toNonIndexed();
    geo0.dispose();
    geo.computeVertexNormals();
    const p = geo.attributes.position, nrm = geo.attributes.normal;
    const cols = new Float32Array(p.count * 3);
    const pal = theme.ground.map((c) => new THREE.Color(c));
    for (let t = 0; t < p.count; t += 3) {
      const y = (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3 - g0;
      const steep = 1 - nrm.getY(t);
      let idx = Math.floor(rnd() * 3);
      if (y > H * 0.55) idx = 4;
      else if (steep > 0.35) idx = 3;
      _col.copy(pal[idx]).multiplyScalar(0.92 + rnd() * 0.12);
      for (let k = 0; k < 3; k++) cols.set([_col.r, _col.g, _col.b], (t + k) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const params = { vertexColors: true };
    if (theme.grid) {
      const gt = this.tex.grid.clone();
      gt.repeat.set(size / 30, size / 30);
      gt.needsUpdate = true;
      params.map = gt;
      params.emissive = new THREE.Color('#5a3cff');
      params.emissiveMap = gt;
      params.emissiveIntensity = Q.post ? 1.2 : 0.7;
    }
    const m = new THREE.Mesh(geo, this.mat(params, { roughness: 1, flatShading: true }));
    if (theme.grid) m.material.userData.ownMap = true;
    m.receiveShadow = Q.shadows;
    this.scene.add(m);
    return heightAt;
  }

  buildDecor(track, theme, heightAt) {
    const Q = this.Q, rnd = mulberry(track.seed * 97 + 3);
    if (!Q.decor) return;
    const area = this.extent + 900;
    const leaf = theme.foliage.map((c) => new THREE.Color(c));
    const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 0.8, 5).translate(0, 0.4, 0);
    const coneG = new THREE.ConeGeometry(1, 2.6, 7).translate(0, 2.0, 0);
    const capG = new THREE.ConeGeometry(0.55, 1.3, 7).translate(0, 2.65, 0);
    const ballG = new THREE.IcosahedronGeometry(1.05, 0).translate(0, 1.7, 0);
    const rockG = new THREE.DodecahedronGeometry(1, 0);
    const cactusG = mergeGeometries([
      new THREE.BoxGeometry(0.5, 3, 0.5).translate(0, 1.5, 0),
      new THREE.BoxGeometry(0.9, 0.35, 0.35).translate(0.55, 1.4, 0),
      new THREE.BoxGeometry(0.35, 1, 0.35).translate(0.9, 1.9, 0),
      new THREE.BoxGeometry(0.8, 0.35, 0.35).translate(-0.5, 1.9, 0),
      new THREE.BoxGeometry(0.35, 0.8, 0.35).translate(-0.8, 2.3, 0),
    ]);
    const mesaG = new THREE.CylinderGeometry(1, 1.18, 1, 7).translate(0, 0.5, 0);
    const crystalG = new THREE.OctahedronGeometry(1, 0).scale(0.8, 2.4, 0.8).translate(0, 1.8, 0);
    const groups = new Map();
    const put = (geo, color, x, y, z, sx, sy, sz, rot, key, extra = {}) => {
      let gr = groups.get(key);
      if (!gr) groups.set(key, (gr = { geo, list: [], extra }));
      gr.list.push([x, y, z, sx, sy, sz, rot, color]);
    };
    const total = Q.decor;
    for (const d of theme.decor) {
      const n = Math.round(total * d.share * (d.type === 'mesa' ? 0.25 : 1));
      for (let i = 0; i < n; i++) {
        const x = this.center.x + (rnd() - 0.5) * area, z = this.center.z + (rnd() - 0.5) * area;
        const dd = this.distAt(x, z);
        if (dd < (d.type === 'mesa' ? 220 : d.type === 'crystal' ? 40 : 12)) continue;
        const y = heightAt(x, z), rot = rnd() * Math.PI * 2, s = 0.75 + rnd() * 0.7;
        const lc = leaf[Math.floor(rnd() * leaf.length)];
        switch (d.type) {
          case 'pine':
            put(trunkG, new THREE.Color('#6b4a2f'), x, y, z, 3 * s, 3 * s, 3 * s, rot, 'trunk');
            put(coneG, lc, x, y, z, 2.6 * s, 3.4 * s, 2.6 * s, rot, 'leaf');
            break;
          case 'round':
            put(trunkG, new THREE.Color('#6b4a2f'), x, y, z, 3 * s, 3.4 * s, 3 * s, rot, 'trunk');
            put(ballG, lc, x, y, z, 3 * s, 3 * s, 3 * s, rot, 'leaf');
            break;
          case 'snowpine':
            put(trunkG, new THREE.Color('#5d4430'), x, y, z, 3 * s, 3 * s, 3 * s, rot, 'trunk');
            put(coneG, lc, x, y, z, 2.6 * s, 3.4 * s, 2.6 * s, rot, 'leaf');
            put(capG, new THREE.Color('#f6fbff'), x, y, z, 2.6 * s, 3.4 * s, 2.6 * s, rot, 'snow');
            break;
          case 'rock': {
            const c = new THREE.Color(theme.ground[3]).multiplyScalar(0.75 + rnd() * 0.2);
            put(rockG, c, x, y + 0.5 * s, z, 3 * s * (0.8 + rnd()), 2 * s, 3 * s, rot, 'rock');
            break;
          }
          case 'cactus':
            put(cactusG, lc, x, y, z, 1.6 * s, 1.6 * s, 1.6 * s, rot, 'cactus');
            break;
          case 'mesa': {
            const c = new THREE.Color(theme.ground[Math.floor(rnd() * 4)]).multiplyScalar(0.9);
            put(mesaG, c, x, y - 2, z, 25 + rnd() * 35, 50 + rnd() * 70, 25 + rnd() * 35, rot, 'mesa');
            break;
          }
          case 'crystal':
            put(crystalG, lc, x, y, z, 2.4 * s, 3.2 * s, 2.4 * s, rot, 'crystal', { glow: true });
            break;
        }
      }
    }
    for (const [key, gr] of groups) {
      const glow = gr.extra.glow;
      const material = glow
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(Q.post ? 1.6 : 1) })
        : this.mat({ color: '#ffffff' }, { roughness: 0.9, flatShading: true });
      if (this.Q.mat === 'lambert' && !glow) material.flatShading = true;
      const im = new THREE.InstancedMesh(gr.geo, material, gr.list.length);
      gr.list.forEach(([x, y, z, sx, sy, sz, rot, color], i) => {
        _q.setFromAxisAngle(_v.set(0, 1, 0), rot);
        _m4.compose(_v2.set(x, y, z), _q, _s.set(sx, sy, sz));
        im.setMatrixAt(i, _m4);
        im.setColorAt(i, color);
      });
      im.castShadow = Q.shadows && key !== 'mesa' && Q.post;
      im.receiveShadow = Q.shadows;
      this.scene.add(im);
    }
    if (Q.clouds && !theme.night) {
      const parts = [];
      for (let i = 0; i < 6; i++) parts.push(new THREE.IcosahedronGeometry(1, 0).scale(1.4, 0.8, 1).translate((i - 2.5) * 1.1, Math.sin(i) * 0.3, Math.cos(i * 2) * 0.6));
      const cg = mergeGeometries(parts);
      const cm = new THREE.InstancedMesh(cg, this.mat({ color: theme.name === 'Abendrot' ? '#ffd3c4' : '#ffffff', emissive: new THREE.Color(theme.name === 'Abendrot' ? '#6b3346' : '#5a6a80'), emissiveIntensity: 0.6, flatShading: true, fog: false }, { roughness: 1 }), Q.clouds);
      for (let i = 0; i < Q.clouds; i++) {
        const a = rnd() * Math.PI * 2, r = 300 + rnd() * 1300, s = 18 + rnd() * 26;
        _m4.compose(_v2.set(this.center.x + Math.cos(a) * r, track.groundY + 220 + rnd() * 200, this.center.z + Math.sin(a) * r), _q.setFromAxisAngle(_v.set(0, 1, 0), rnd() * 6), _s.set(s, s * 0.7, s));
        cm.setMatrixAt(i, _m4);
      }
      this.scene.add(cm);
    }
  }

  buildTrackMeshes(track, theme) {
    const T = this.tex, Q = this.Q, glow = Q.post ? 1.5 : 0.55;
    const defs = {
      road: { p: { map: T.road }, std: { roughness: 0.78 } },
      ice: { p: { map: T.ice }, std: { roughness: 0.1, metalness: 0.05 } },
      sand: { p: { map: T.sand }, std: { roughness: 1 } },
      boost: { p: { map: T.boost, emissive: new THREE.Color('#ff5a00'), emissiveMap: T.boost, emissiveIntensity: 0.9 * glow }, std: { roughness: 0.5 } },
      jump: { p: { map: T.jump, emissive: new THREE.Color('#00ff88'), emissiveMap: T.jump, emissiveIntensity: 0.6 * glow }, std: { roughness: 0.5 } },
    };
    if (theme.night) {
      defs.road.p.emissive = new THREE.Color('#ffffff');
      defs.road.p.emissiveMap = T.road;
      defs.road.p.emissiveIntensity = 0.12 * glow;
    }
    const mk = (g, material, cast = true) => {
      if (!g.pos.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3));
      if (g.uv.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, material);
      m.receiveShadow = Q.shadows;
      m.castShadow = Q.shadows && cast;
      this.scene.add(m);
    };
    for (const name of SURF_NAMES) mk(track.geo[name], this.mat({ color: '#ffffff', ...defs[name].p }, defs[name].std));
    mk(track.geo.wall, this.mat({ color: theme.wall }, { roughness: 0.55 }));
    const topP = { color: theme.wallTop };
    if (theme.night || Q.post) { topP.emissive = new THREE.Color(theme.wallTop); topP.emissiveIntensity = theme.night ? 0.9 * glow : 0.12; }
    mk(track.geo.walltop, this.mat(topP, { roughness: 0.4 }));
    mk(track.geo.slab, this.mat({ color: theme.slab }, { roughness: 0.9 }), false);
  }

  buildPillars(track, theme) {
    const list = track.pillars;
    if (!list.length) return;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mat({ color: theme.pillar }, { roughness: 0.85 }), list.length);
    list.forEach((p, i) => {
      _m4.compose(_v2.set(p.x, (p.top + p.bottom) / 2, p.z), _q.identity(), _s.set(p.w, p.top - p.bottom, p.w));
      im.setMatrixAt(i, _m4);
    });
    im.castShadow = this.Q.shadows;
    im.receiveShadow = this.Q.shadows;
    this.scene.add(im);
  }

  buildGates(track) {
    const Q = this.Q, glow = Q.post ? 3 : 1;
    this.gateMeshes = [];
    const post = this.mat({ color: '#f2f4f7' }, { roughness: 0.5 });
    const dark = this.mat({ color: '#1a1e28' }, { roughness: 0.6 });
    for (const g of [track.startGate, ...track.gates]) {
      const grp = new THREE.Group();
      grp.position.fromArray(g.p);
      basisFromArrays(g.R, g.U, [-g.F[0], -g.F[1], -g.F[2]], grp.quaternion);
      const half = g.w / 2 + WT + 0.9, H = 7.5;
      for (const sx of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, H, 0.9), post);
        m.position.set(sx * half, H / 2 - 0.8, 0);
        m.castShadow = Q.shadows;
        grp.add(m);
      }
      const label = g.type === 'cp' ? 'CHECKPOINT' : g.type === 'finish' ? 'ZIEL' : 'START';
      const bt = bannerTexture(label, g.type, Q.aniso);
      const bm = this.mat({ map: bt, color: '#ffffff' }, { roughness: 0.6 });
      bm.userData.ownMap = true;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.9, 1.6, 0.5), [dark, dark, dark, dark, bm, bm]);
      beam.position.set(0, H - 1.2, 0);
      beam.castShadow = Q.shadows;
      grp.add(beam);
      const col = new THREE.Color(g.type === 'cp' ? '#2fd0ff' : '#ffd23a').multiplyScalar(glow);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.18, 0.62), new THREE.MeshBasicMaterial({ color: col }));
      strip.position.set(0, H - 2.1, 0);
      grp.add(strip);
      this.scene.add(grp);
      this.gateMeshes.push({ g, strip, base: col.clone() });
    }
  }

  setGateStates(cpHitGates) {
    if (!this.gateMeshes) return;
    const glow = this.Q.post ? 3 : 1;
    this.gateMeshes.forEach((gm, i) => {
      if (gm.g.type !== 'cp') return;
      const hit = cpHitGates.includes(i - 1);
      gm.strip.material.color.copy(hit ? new THREE.Color('#3dff8a').multiplyScalar(glow) : gm.base);
    });
  }

  buildObstacles(track) {
    const Q = this.Q;
    this.obsMeshes = [];
    const tmp = [];
    const hz = this.mat({ map: this.tex.hazard, color: '#ffffff' }, { roughness: 0.5 });
    const red = this.mat({ color: '#e8333a' }, { roughness: 0.45, metalness: 0.2 });
    const orange = this.mat({ color: '#ff8a1f', map: this.tex.hazard }, { roughness: 0.5 });
    const steel = this.mat({ color: '#9aa4b2' }, { roughness: 0.4, metalness: 0.7 });
    for (const ob of track.obstacles) {
      const parts = obstacleParts(ob, 0, tmp);
      const meshes = parts.map((pt) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(pt.h[0] * 2, pt.h[1] * 2, pt.h[2] * 2), pt.look === 'hammer' ? red : pt.look === 'block' ? orange : hz);
        m.castShadow = Q.shadows;
        this.scene.add(m);
        return m;
      });
      const fr = obstacleFrame(ob);
      let arm = null;
      if (ob.kind === 'pendulum') {
        for (const p of fr.posts) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, fr.postH, 0.8), steel);
          m.position.fromArray(p);
          basisFromArrays(ob.R, ob.U, [-ob.F[0], -ob.F[1], -ob.F[2]], m.quaternion);
          m.castShadow = Q.shadows;
          this.scene.add(m);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(fr.beamW, 0.8, 0.8), steel);
        beam.position.fromArray(fr.beam);
        basisFromArrays(ob.R, ob.U, [-ob.F[0], -ob.F[1], -ob.F[2]], beam.quaternion);
        this.scene.add(beam);
        arm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 6), steel);
        this.scene.add(arm);
        arm.userData.pivot = new THREE.Vector3().fromArray(fr.pivot);
      } else if (ob.kind === 'spinner') {
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.8, 10), steel);
        hub.position.fromArray(fr.hub);
        basisFromArrays(ob.R, ob.U, [-ob.F[0], -ob.F[1], -ob.F[2]], hub.quaternion);
        this.scene.add(hub);
      }
      this.obsMeshes.push({ ob, meshes, arm });
    }
    this.updateObstacles(0);
  }

  updateObstacles(t) {
    const tmp = this._tmpParts || (this._tmpParts = []);
    for (const o of this.obsMeshes) {
      obstacleParts(o.ob, t, tmp);
      tmp.forEach((pt, i) => {
        const m = o.meshes[i];
        m.position.fromArray(pt.c);
        basisFromArrays(pt.ax, pt.ay, pt.az, m.quaternion);
      });
      if (o.arm) {
        const head = _v.fromArray(tmp[0].c), piv = o.arm.userData.pivot;
        o.arm.position.copy(head).add(piv).multiplyScalar(0.5);
        const len = head.distanceTo(piv);
        o.arm.scale.set(1, len, 1);
        o.arm.quaternion.setFromUnitVectors(_v2.set(0, 1, 0), _v3.copy(piv).sub(head).normalize());
      }
    }
  }

  // Trackside cameras for replays: every ~70 m, alternating sides, a bit above the barrier.
  buildTvCams(track) {
    const S = track.samples, cams = [];
    let next = 30, side = 1;
    for (const s of S) {
      if (s.s < next || s.U[1] < 0.8) continue;
      next = s.s + 60 + ((s.idx * 37) % 30);
      const off = s.w / 2 + 7 + ((s.idx * 13) % 8);
      cams.push({
        p: new THREE.Vector3(s.p[0] + s.R[0] * off * side, s.p[1] + 4.5 + ((s.idx * 7) % 5), s.p[2] + s.R[2] * off * side),
        idx: s.idx,
      });
      side = -side;
    }
    this.tvCams = cams;
    this.tvCur = 0;
  }

  // Workshop overlays: beacon at the insertion point, red marks where the road overlaps.
  setEditorMarks(at, bad) {
    if (!this.beacon) return;
    this.beacon.visible = !!at;
    if (at) {
      this.beacon.position.fromArray(at.p);
      const k = at.w / 2 + 1.2;
      this.beacon.children[0].scale.set(k, k, k);
    }
    for (const m of this.marks.children) { m.geometry.dispose(); m.material.dispose(); }
    this.marks.clear();
    for (const p of bad || []) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff4436', transparent: true, opacity: 0.55, depthWrite: false }));
      m.position.fromArray(p);
      this.marks.add(m);
    }
  }

  clearSkids() { this.skids?.clear(); }

  placeCar(car, p, q, info) {
    car.group.position.copy(p);
    car.group.quaternion.copy(q);
    if (info) {
      car.spin += (info.fwd / 0.38) * info.dt;
      for (const w of car.wheels) w.rotation.x = -car.spin;
      for (const f of car.front) f.rotation.y = -info.steer * 0.42;
    }
  }

  // st: per-frame state from the game loop.
  frame(dt, st) {
    if (!this.scene) return;
    this.time += dt;
    this.skyMesh.material.uniforms.time.value = this.time;
    const cam = this.camera;
    this.updateObstacles(st.obsT ?? 0);

    if (st.mode === 'menu') {
      const a = this.time * 0.05;
      const r = this.extent * 0.5 + 60;
      cam.up.set(0, 1, 0);
      cam.position.set(this.center.x + Math.cos(a) * r, this.track.bounds.maxY + 35 + this.extent * 0.14, this.center.z + Math.sin(a) * r);
      cam.lookAt(this.center.x, this.center.y - 5, this.center.z);
      cam.fov = 58;
      // shift the picture right so the track is not hidden behind the menu card
      const w = this.container.clientWidth || innerWidth, h = this.container.clientHeight || innerHeight;
      if (w > 700) cam.setViewOffset(w, h, -w * (st.offset ?? 0.2), 0, w, h);
      else cam.clearViewOffset();
      cam.updateProjectionMatrix();
      this.car.group.visible = true;
      this.placeCar(this.car, st.carP, st.carQ, null);
      for (const g of this.ghosts) g.group.visible = false;
      this.followLight(this.center);
      if (this.fx) this.fx.uniforms.uSpeed.value = 0;
      this.draw();
      return;
    }

    if (st.mode === 'editor') {
      const o = st.orbit;
      cam.up.set(0, 1, 0);
      const cp = Math.cos(o.pitch);
      cam.position.set(o.target.x + Math.sin(o.yaw) * cp * o.dist, o.target.y + Math.sin(o.pitch) * o.dist, o.target.z + Math.cos(o.yaw) * cp * o.dist);
      cam.lookAt(o.target);
      cam.fov = 55;
      const w = this.container.clientWidth || innerWidth, h = this.container.clientHeight || innerHeight;
      if (w > 900) cam.setViewOffset(w, h, -w * 0.17, 0, w, h); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
      this.car.group.visible = true;
      this.placeCar(this.car, st.carP, st.carQ, null);
      for (const g of this.ghosts) g.group.visible = false;
      if (this.beacon.visible) this.beacon.children[0].rotation.z = this.time;
      this.followLight(o.target);
      if (this.fx) this.fx.uniforms.uSpeed.value = 0;
      this.draw();
      return;
    }

    if (st.teleport || this.snapCamera) this.carQ.copy(st.carQ);
    else this.carQ.slerp(st.carQ, 1 - Math.exp(-28 * dt));
    this.placeCar(this.car, st.carP, this.carQ, { fwd: st.fwd, steer: st.steer, dt });
    this.car.group.visible = st.camMode !== 2;
    if (this.car.flame) {
      this.car.flame.visible = st.boost > 0;
      const s = 0.6 + Math.random() * 0.5;
      this.car.flame.scale.set(1, 1, s);
    }
    st.ghosts.forEach((g, i) => {
      const gh = this.ghosts[i];
      if (!gh) return;
      gh.group.visible = !!g.show;
      if (g.show) this.placeCar(gh, g.p, g.q, null);
    });

    // Chase camera: follows a smoothed car frame, rolls with the car through loops.
    _v.set(0, 0, -1).applyQuaternion(this.carQ);
    _v2.set(0, 1, 0).applyQuaternion(this.carQ);
    if (st.teleport || this.snapCamera) {
      this.camF.copy(_v); this.camU.copy(_v2);
      this.snapCamera = false;
    } else {
      this.camF.lerp(_v, 1 - Math.exp(-10 * dt)).normalize();
      this.camU.lerp(_v2, 1 - Math.exp(-7 * dt)).normalize();
    }
    const sp = st.speed;
    if (st.mode === 'replay' && st.camStyle !== 'chase') {
      cam.up.set(0, 1, 0);
      if (st.camStyle === 'heli') {
        _v3.copy(st.vel).setY(0);
        if (_v3.lengthSq() < 1) _v3.set(_v.x, 0, _v.z);
        _v3.normalize();
        const tgt = this._heli || (this._heli = new THREE.Vector3().copy(st.carP));
        const want = _s.copy(st.carP).addScaledVector(_v3, -22);
        want.y += 26;
        if (st.teleport || this.snapCamera) tgt.copy(want); else tgt.lerp(want, 1 - Math.exp(-2.5 * dt));
        cam.position.copy(tgt);
        cam.lookAt(st.carP);
        cam.fov = 50;
      } else {
        // trackside: the closest camera, kept until another one is clearly closer
        const cams = this.tvCams;
        let bi = this.tvCur, bd = cams[bi] ? cams[bi].p.distanceToSquared(st.carP) : Infinity;
        for (let i = 0; i < cams.length; i++) {
          const d = cams[i].p.distanceToSquared(st.carP);
          if (d < bd * 0.55) { bd = d; bi = i; }
        }
        if (bi !== this.tvCur) { this.tvCur = bi; }
        const c = cams[bi];
        if (c && bd < 140 * 140) {
          cam.position.copy(c.p);
          cam.lookAt(st.carP);
          const dist = Math.sqrt(bd);
          cam.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(7.5 / Math.max(1, dist))), 9, 62);
        } else {
          cam.position.copy(st.carP).addScaledVector(_v, -9).add(_v3.set(0, 4, 0));
          cam.lookAt(st.carP);
          cam.fov = 60;
        }
      }
      this.snapCamera = false;
      cam.clearViewOffset();
      cam.updateProjectionMatrix();
      this.followLight(st.carP);
      if (this.fx) this.fx.uniforms.uSpeed.value = 0;
      this.draw();
      return;
    }
    if (st.camMode === 2) {
      cam.position.copy(st.carP).addScaledVector(_v2, 0.72).addScaledVector(_v, 0.2);
      cam.up.copy(_v2);
      _v3.copy(cam.position).addScaledVector(_v, 10).addScaledVector(_v2, 0.2);
      cam.lookAt(_v3);
    } else {
      const dist = (st.camMode === 1 ? 5.2 : 7.2) + Math.min(2.5, sp * 0.025);
      const hgt = st.camMode === 1 ? 1.75 : 2.5;
      cam.position.copy(st.carP).addScaledVector(this.camF, -dist).addScaledVector(this.camU, hgt);
      // keep the camera on the driving side of the road (loops, tunnels, steep banks)
      const o = _v3.copy(st.carP).addScaledVector(_v2, 1.0);
      const dx = cam.position.x - o.x, dy = cam.position.y - o.y, dz = cam.position.z - o.z;
      const len = Math.hypot(dx, dy, dz);
      const h = this.track.world.raycast(o.x, o.y, o.z, dx / len, dy / len, dz / len, len, 7, this._camHit || (this._camHit = {}));
      if (h) cam.position.set(o.x + (dx / len) * Math.max(0.5, h.t - 0.45), o.y + (dy / len) * Math.max(0.5, h.t - 0.45), o.z + (dz / len) * Math.max(0.5, h.t - 0.45));
      cam.up.copy(this.camU);
      _v3.copy(st.carP).addScaledVector(this.camU, 1.1).addScaledVector(this.camF, 3.5);
      cam.lookAt(_v3);
    }
    if (this.shake > 0) {
      cam.position.x += (Math.random() - 0.5) * this.shake;
      cam.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 2.5);
    }
    cam.fov = 68 + clamp((sp - 15) * 0.32, 0, 26);
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    this.followLight(st.carP);

    if (this.particles) {
      const P = this.particles;
      _v3.crossVectors(_v, _v2);
      if (st.boost > 0) {
        for (let k = 0; k < 2; k++) {
          const sx = (Math.random() - 0.5) * 1.1;
          P.spawn(st.carP.x + _v.x * -2.5 + _v3.x * sx, st.carP.y + _v.y * -2.5 + _v3.y * sx - 0.1, st.carP.z + _v.z * -2.5 + _v3.z * sx,
            st.vel.x * 0.92 + (Math.random() - 0.5) * 2, st.vel.y * 0.92 + Math.random(), st.vel.z * 0.92 + (Math.random() - 0.5) * 2,
            _col.set('#ff8a2a').multiplyScalar(this.Q.post ? 1.6 : 0.8), 0.22);
        }
      }
      if (st.grounded && (st.surf === SURF.sand || st.slip > 6) && sp > 8) {
        const c = st.surf === SURF.sand ? '#c9a46a' : st.surf === SURF.ice ? '#dff4ff' : '#b8bec8';
        for (const sx of [-0.9, 0.9]) {
          P.spawn(st.carP.x - _v.x * 1.4 + _v3.x * sx - _v2.x * 0.5, st.carP.y - _v.y * 1.4 + _v3.y * sx - _v2.y * 0.5, st.carP.z - _v.z * 1.4 + _v3.z * sx - _v2.z * 0.5,
            st.vel.x * 0.7 + (Math.random() - 0.5) * 4, st.vel.y * 0.7 + Math.random() * 3, st.vel.z * 0.7 + (Math.random() - 0.5) * 4, _col.set(c).multiplyScalar(0.45), 0.6, 4);
        }
      }
      if (st.sparks) {
        for (let k = 0; k < 14; k++) P.spawn(st.carP.x, st.carP.y, st.carP.z, (Math.random() - 0.5) * 14, Math.random() * 8, (Math.random() - 0.5) * 14, _col.set('#ffd27a').multiplyScalar(this.Q.post ? 2.5 : 1.2), 0.45, 18);
      }
      P.update(dt);
    }
    if (this.skids) {
      const sk = this.skids;
      if (st.teleport) sk.cut();
      const sliding = st.grounded && sp > 4 && (st.slip > 3 || (st.braking && st.fwd > 8));
      if (sliding && st.surf !== SURF.boost && st.surf !== SURF.jump) {
        _v3.crossVectors(_v, _v2).normalize();
        const k = st.surf === SURF.ice ? 0.18 : st.surf === SURF.sand ? 0.32 : clamp(0.22 + (st.slip - 3) / 14 + (st.braking ? 0.2 : 0), 0.2, 0.7);
        const c = st.surf === SURF.sand ? this._skidSand || (this._skidSand = new THREE.Color('#7a5a30'))
          : st.surf === SURF.ice ? this._skidIce || (this._skidIce = new THREE.Color('#ffffff'))
          : this._skidRoad || (this._skidRoad = new THREE.Color(this.theme.night ? '#05050c' : '#141518'));
        const wp = this._wp || (this._wp = new THREE.Vector3());
        for (const [w, sx] of [[0, -0.98], [1, 0.98]]) {
          wp.copy(st.carP).addScaledVector(_v3, sx).addScaledVector(_v2, -0.57).addScaledVector(_v, -1.35);
          sk.add(w, wp, _v3, k, c);
        }
      } else sk.cut();
      sk.flush();
    }
    if (this.fx) this.fx.uniforms.uSpeed.value = clamp((sp - 25) / 70, 0, 1) * (st.boost > 0 ? 1.25 : 1);
    this.draw();
  }

  followLight(target) {
    const sun = this.sun;
    sun.position.copy(target).addScaledVector(this.sunDir, 220);
    sun.target.position.copy(target);
    sun.target.updateMatrixWorld();
  }

  draw() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
