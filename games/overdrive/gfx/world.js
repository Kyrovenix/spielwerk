// Builds the place around a track: sky, light, fog, road, barriers, terrain, water, buildings,
// props, ramps, dividers, breakable objects and the start gantry. Static geometry is merged
// per 100 m chunk so far chunks can be hidden and frustum culling stays cheap.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { STEP } from '../game/track.js';
import { clamp, lerp, smoothstep, fbm, ridged, noise2, mulberry, hashStr } from '../util.js';
import { roadTextures, groundDetail, barrierTex, curbTex, chevronTex, stripeTex, checkerTex, bannerTex, waterNormal, cloudTex } from './textures.js';
import { Batch, P, building, propMaterials, colorize, mat4 } from './props.js';

const CH = 50; // samples per chunk (100 m)

// ---------- nearest-sample grid (approximate distance transform) ----------
class DistGrid {
  constructor(track, margin = 900, cell = 8) {
    const b = track.bounds;
    this.cell = cell; this.x0 = b.minX - margin; this.z0 = b.minZ - margin;
    this.nx = Math.ceil((b.maxX - b.minX + 2 * margin) / cell) + 1; this.nz = Math.ceil((b.maxZ - b.minZ + 2 * margin) / cell) + 1;
    const N = this.nx * this.nz, near = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(1e9);
    const px = track.px, pz = track.pz;
    const cd = (k, i) => { const x = this.x0 + (k % this.nx) * cell, z = this.z0 + Math.floor(k / this.nx) * cell; return Math.hypot(px[i] - x, pz[i] - z); };
    for (let i = 0; i < track.n; i++) {
      const cx = Math.round((px[i] - this.x0) / cell), cz = Math.round((pz[i] - this.z0) / cell);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= this.nx || z >= this.nz) continue;
        const k = z * this.nx + x, d = cd(k, i); if (d < dist[k]) { dist[k] = d; near[k] = i; }
      }
    }
    const nx = this.nx, nz = this.nz;
    const tryN = (k, k2) => { const i = near[k2]; if (i < 0) return; const d = cd(k, i); if (d < dist[k]) { dist[k] = d; near[k] = i; } };
    for (let pass = 0; pass < 2; pass++) {
      for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const k = z * nx + x; if (x > 0) tryN(k, k - 1); if (z > 0) { tryN(k, k - nx); if (x > 0) tryN(k, k - nx - 1); if (x < nx - 1) tryN(k, k - nx + 1); } }
      for (let z = nz - 1; z >= 0; z--) for (let x = nx - 1; x >= 0; x--) { const k = z * nx + x; if (x < nx - 1) tryN(k, k + 1); if (z < nz - 1) { tryN(k, k + nx); if (x < nx - 1) tryN(k, k + nx + 1); if (x > 0) tryN(k, k + nx - 1); } }
    }
    this.near = near; this.dist = dist;
  }
  idx(x, z) { const cx = Math.round((x - this.x0) / this.cell), cz = Math.round((z - this.z0) / this.cell); if (cx < 0 || cz < 0 || cx >= this.nx || cz >= this.nz) return -1; return cz * this.nx + cx; }
  nearest(x, z) { const k = this.idx(x, z); return k < 0 ? -1 : this.near[k]; }
  d(x, z) { const k = this.idx(x, z); return k < 0 ? 1e9 : this.dist[k]; }
}

// ---------- the night sky ----------
function nightSky(sky) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(sky.top) }, hor: { value: new THREE.Color(sky.horizon) }, glow: { value: new THREE.Color(sky.glow) }, stars: { value: sky.stars ?? 1 }, moonDir: { value: new THREE.Vector3(-0.4, 0.5, -0.75).normalize() } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top, hor, glow, moonDir; uniform float stars; varying vec3 vW;
      float h(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){ vec3 d = normalize(vW - cameraPosition); float y = d.y;
        vec3 c = mix(hor, top, smoothstep(-0.02, 0.55, y));
        c += glow * pow(1.0 - abs(y), 6.0) * 0.9;
        if (y > 0.0) { vec3 q = floor(d * 380.0); float s = h(q); float tw = step(0.9965, s) * smoothstep(0.0, 0.25, y); c += vec3(0.9, 0.95, 1.0) * tw * stars * (0.4 + 0.6 * h(q + 3.1)) * 1.6; }
        float md = dot(d, moonDir); c += vec3(1.0, 0.97, 0.9) * smoothstep(0.9993, 0.9996, md) * 3.0 + vec3(0.5, 0.6, 0.9) * pow(max(md, 0.0), 400.0) * 0.5;
        if (y < 0.0) c = mix(hor, hor * 0.3, smoothstep(0.0, -0.2, y));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const g = new THREE.SphereGeometry(5000, 32, 16);
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

// ---------- materials of the world ----------
function worldMaterials(env, night) {
  const wet = env.wet || (env.rain ? 1 : 0);
  const rt = roadTextures(env, wet ? 1 : 0);
  const road = new THREE.MeshStandardMaterial({ map: rt.map, roughnessMap: rt.roughness, normalMap: rt.normal, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 1, metalness: 0, envMapIntensity: wet ? 1.6 : 0.8 });
  const gd = groundDetail(env.terrain.style === 'alpine' ? 'snow' : env.terrain.style === 'canyon' || env.terrain.style === 'island' ? 'sand' : 'generic');
  gd.map.repeat.set(1, 1); gd.normal.repeat.set(1, 1);
  const terrain = new THREE.MeshStandardMaterial({ vertexColors: true, map: gd.map, normalMap: gd.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95, envMapIntensity: 0.6 });
  const bt = barrierTex(env.barrier === 'guardrail' ? 'guardrail' : env.barrier === 'stone' ? 'stone' : env.barrier === 'drystone' ? 'drystone' : env.barrier === 'wood' ? 'wood' : 'concrete');
  const barrier = new THREE.MeshStandardMaterial({ map: bt, roughness: env.barrier === 'guardrail' ? 0.35 : 0.85, metalness: env.barrier === 'guardrail' ? 0.8 : 0 });
  const curbKind = env.road.curb === 'none' ? null : env.road.curb;
  const shoulder = new THREE.MeshStandardMaterial({ color: env.terrain.style === 'flat' ? 0x8a8a88 : 0x6e665c, roughness: 0.95, map: gd.map });
  const curb = curbKind ? new THREE.MeshStandardMaterial({ map: curbTex(curbKind), roughness: 0.6 }) : shoulder;
  const concrete = new THREE.MeshStandardMaterial({ map: barrierTex('concrete'), color: 0xb8b8b4, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 1 });
  const ramp = new THREE.MeshStandardMaterial({ map: chevronTex(), roughness: 0.55, metalness: 0.2 });
  const stripe = new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.6 });
  const lightStrip = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.4) });
  return { road, terrain, barrier, curb, shoulder, concrete, dark, ramp, stripe, lightStrip };
}

// strip across the road between d0 and d1 (lifted by h)
function strip(track, i0, i1, d0, d1, h, uv0, uv1, vLen = 24, cols = 2) {
  const pos = [], uv = [], nrm = [], idx = [];
  let cnt = 0;
  for (let i = i0; i <= i1; i++) {
    const k = track.closed ? ((i % track.n) + track.n) % track.n : clamp(i, 0, track.n - 1);
    for (let c = 0; c <= cols; c++) {
      const d = lerp(d0, d1, c / cols);
      pos.push(track.px[k] + track.rx[k] * d + track.ux[k] * h, track.py[k] + track.ry[k] * d + track.uy[k] * h, track.pz[k] + track.rz[k] * d + track.uz[k] * h);
      nrm.push(track.ux[k], track.uy[k], track.uz[k]);
      uv.push(lerp(uv0, uv1, c / cols), (i * STEP) / vLen);
    }
    cnt++;
  }
  for (let a = 0; a < cnt - 1; a++) for (let c = 0; c < cols; c++) { const p0 = a * (cols + 1) + c, p1 = p0 + cols + 1; idx.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const PROFILES = {
  concrete: [[0, 0], [0.08, 0.08], [0.16, 0.36], [0.24, 0.95], [0.5, 0.95], [0.56, 0]],
  stone: [[0, 0], [0, 0.9], [0.06, 1.0], [0.5, 1.0], [0.56, 0]],
  drystone: [[0, 0], [0.06, 0.8], [0.44, 0.84], [0.52, 0]],
  wood: [[0, 0.55], [0, 0.85], [0.08, 0.85], [0.08, 0.55]],
  guardrail: [[0, 0.42], [0.08, 0.5], [0.02, 0.6], [0.08, 0.7], [0, 0.78], [0.04, 0.8]],
  railing: [[0, 0.95], [0.05, 1.05], [0.1, 0.95]],
};

export function buildWorld(track, env, q, opts = {}) {
  const t0 = performance.now();
  const night = env.time === 'night';
  const scene = new THREE.Scene();
  const rnd = mulberry(hashStr(track.id + ':world'));
  const M = worldMaterials(env, night);
  const PM = propMaterials(env, night);
  const world = { scene, chunks: [], far: [], tiles: [], env, night, track, disposables: [], q };
  const density = q.density ?? 1;
  const dist = new DistGrid(track, 900, 8);
  world.distGrid = dist;

  // ---- sky, sun, fog, environment ----
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - env.sun.elev), THREE.MathUtils.degToRad(env.sun.azim));
  world.sunDir = sunDir;
  let sky;
  if (env.sky.night) sky = nightSky(env.sky);
  else {
    sky = new Sky(); sky.scale.setScalar(4500); sky.frustumCulled = false;
    // the analytic sky is far brighter than the lit scene: scale it down
    sky.material.uniforms.skyGain = { value: env.sky.gain ?? (env.time === 'sunset' ? 0.42 : env.time === 'golden' ? 0.36 : env.sky.overcast ? 0.3 : 0.26) };
    sky.material.fragmentShader = 'uniform float skyGain;\n' + sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * skyGain, 1.0 );');
    sky.material.needsUpdate = true;
    const u = sky.material.uniforms;
    u.turbidity.value = env.sky.turbidity; u.rayleigh.value = env.sky.rayleigh; u.mieCoefficient.value = env.sky.mie; u.mieDirectionalG.value = env.sky.mieG; u.sunPosition.value.copy(sunDir);
  }
  scene.add(sky); world.sky = sky;
  // clouds dome
  if (!env.sky.night || env.rain) {
    const cover = env.sky.overcast ? 0.9 : env.rain ? 0.85 : env.time === 'sunset' ? 0.45 : 0.38;
    const ct = cloudTex(hashStr(env.name) % 97, cover); ct.repeat.set(2.5, 2.5);
    const tint = env.rain ? new THREE.Color(0x3a2c4a) : env.time === 'sunset' ? new THREE.Color(1.15, 0.78, 0.62) : env.time === 'golden' ? new THREE.Color(1.1, 0.92, 0.78) : env.sky.overcast ? new THREE.Color(0.78, 0.8, 0.84) : new THREE.Color(1, 1, 1);
    const cm = new THREE.MeshBasicMaterial({ map: ct, color: tint, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, opacity: env.sky.overcast ? 0.95 : 0.9 });
    const cg = new THREE.SphereGeometry(4200, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.46);
    const clouds = new THREE.Mesh(cg, cm); clouds.frustumCulled = false; clouds.renderOrder = -9;
    scene.add(clouds); world.clouds = clouds;
  }
  const sun = new THREE.DirectionalLight(env.sun.color, env.sun.int);
  sun.position.copy(sunDir).multiplyScalar(300);
  sun.castShadow = q.shadows > 0;
  if (sun.castShadow) {
    sun.shadow.mapSize.set(q.shadows, q.shadows);
    const r = q.shadowRange || 70;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 900 });
    sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.04;
    sun.shadow.radius = q.shadowSoft || 1;
  }
  scene.add(sun, sun.target); world.sun = sun;
  const hemi = new THREE.HemisphereLight(env.hemi.sky, env.hemi.ground, env.hemi.int);
  scene.add(hemi); world.hemi = hemi;
  scene.fog = new THREE.FogExp2(env.fog.color, env.fog.density * (q.fogScale || 1));
  scene.background = new THREE.Color(env.fog.color);
  // environment map from the sky (+ a ground disc and city glow at night)
  {
    const es = new THREE.Scene();
    const sk2 = sky.clone(); sk2.material = sky.material; es.add(sk2);
    if (world.clouds) { const c2 = world.clouds.clone(); es.add(c2); }
    const ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(env.hemi.ground).multiplyScalar(night ? 0.4 : 0.55) }));
    ground.position.y = -30; es.add(ground);
    if (night) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; const g = new THREE.Mesh(new THREE.PlaneGeometry(300, 60 + rnd() * 120), new THREE.MeshBasicMaterial({ color: new THREE.Color([0xff40c0, 0x40c0ff, 0xffa040, 0xffffff][k % 4]).multiplyScalar(1.2), side: THREE.DoubleSide })); g.position.set(Math.cos(a) * 1500, 40, Math.sin(a) * 1500); g.lookAt(0, 40, 0); es.add(g); }
    const pm = new THREE.PMREMGenerator(opts.renderer);
    const rt = pm.fromScene(es, 0.02, 0.1, 10000);
    scene.environment = rt.texture;
    world.envRT = rt; pm.dispose();
  }

  // ---- road chunks ----
  const hwMax = (i) => track.hw[i];
  const n = track.n, chunkCount = Math.ceil(n / CH);
  const tunnelAt = (i) => track.isIn(track.tunnels, i * STEP);
  const galleryAt = (i) => track.isIn(track.galleries, i * STEP);
  const bridgeAt = (i) => track.isIn(track.bridges, i * STEP);
  const shoulderW = 1.3, barrierD = 1.4;
  const kindBarrier = env.barrier;
  const lampsOn = ['neon', 'metro', 'hafen', 'azur'].includes(opts.envId) || env.city === 'downtown' || env.city === 'neon' || env.city === 'industrial';
  const lampCol = env.city === 'industrial' ? 0xffa040 : env.city === 'neon' ? 0xd8e4ff : 0xffe2b0;
  const lampEvery = env.city === 'villas' ? 70 : 46;
  for (let c = 0; c < chunkCount; c++) {
    const i0 = c * CH, i1 = track.closed ? Math.min((c + 1) * CH, n) : Math.min((c + 1) * CH, n - 1);
    if (i1 <= i0) continue;
    const group = new THREE.Group();
    const add = (g, m, cast = false, recv = true, l1 = true) => { const me = new THREE.Mesh(g, m); me.castShadow = cast; me.receiveShadow = recv; if (l1) me.layers.enable(1); group.add(me); return me; };
    // road surface: per sample half-width varies, build with normalised columns
    {
      const pos = [], uv = [], nrm = [], idx = []; const cols = 4; let cnt = 0;
      for (let i = i0; i <= i1; i++) {
        const k = ((i % n) + n) % n, hw = hwMax(k);
        for (let cc = 0; cc <= cols; cc++) {
          const d = lerp(-hw, hw, cc / cols);
          pos.push(track.px[k] + track.rx[k] * d, track.py[k] + track.ry[k] * d + 0.02, track.pz[k] + track.rz[k] * d);
          nrm.push(track.ux[k], track.uy[k], track.uz[k]); uv.push(cc / cols, i * STEP / 24);
        }
        cnt++;
      }
      for (let a = 0; a < cnt - 1; a++) for (let cc = 0; cc < cols; cc++) { const p0 = a * (cols + 1) + cc, p1 = p0 + cols + 1; idx.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      g.computeTangents?.();
      add(g, M.road, false, true);
    }
    // shoulders, curbs, barriers, skirts per side (sample-wise half width)
    for (const side of [-1, 1]) {
      // shoulder strip: build sample-wise with variable width
      const sp = [], su = [], sn = [], si = []; let cnt = 0;
      for (let i = i0; i <= i1; i++) {
        const k = ((i % n) + n) % n, hw = hwMax(k);
        for (const [dd, h] of [[hw, 0.02], [hw + shoulderW, 0.06]]) {
          const d = side * dd; sp.push(track.px[k] + track.rx[k] * d, track.py[k] + track.ry[k] * d + h, track.pz[k] + track.rz[k] * d); sn.push(track.ux[k], track.uy[k], track.uz[k]); su.push(dd === hw ? 0 : 1, i * STEP / 4);
        }
        cnt++;
      }
      for (let a = 0; a < cnt - 1; a++) { const p0 = a * 2, p1 = p0 + 2; if (side > 0) si.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1); else si.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); g.setIndex(si);
      add(g, M.curb, false, true);
      // barrier and skirt, split into runs (tunnel / bridge / normal)
      let runStart = i0;
      const kindAt = (i) => (tunnelAt(i) ? 'tunnel' : galleryAt(i) && side < 0 ? 'gallery' : bridgeAt(i) ? 'bridge' : 'normal');
      let cur = kindAt(i0);
      const flush = (a, b, kind) => {
        if (b <= a) return;
        const hwA = hwMax(((a % n) + n) % n);
        const dB = hwA + shoulderW + 0.1;
        if (kind === 'normal' || kind === 'gallery') {
          const prof = PROFILES[kindBarrier] || PROFILES.concrete;
          add(sweepVar(track, a, b, side, shoulderW + 0.1, prof, kindBarrier === 'stone' ? 6 : 4), M.barrier, true, true);
          if (kindBarrier === 'guardrail' || kindBarrier === 'wood') {
            const bt = new Batch();
            for (let i = a; i <= b; i += 2) { const k = ((i % n) + n) % n, d = side * (hwMax(k) + shoulderW + 0.15); bt.add('metal', colorize(new THREE.BoxGeometry(0.12, 0.9, 0.12), kindBarrier === 'wood' ? 0x6b4a2e : 0x9aa0a6), mat4(track.px[k] + track.rx[k] * d, track.py[k] + track.ry[k] * d + 0.45, track.pz[k] + track.rz[k] * d, track.head[k])); }
            bt.build(PM, group);
          }
          add(sweepVar(track, a, b, side, shoulderW + 0.1, [[0.56, 0], [0.7, -4.5]], 8), M.dark, false, true, false);
        } else if (kind === 'bridge') {
          add(sweepVar(track, a, b, side, shoulderW + 0.1, PROFILES.railing, 2), M.barrier, true, true);
          add(sweepVar(track, a, b, side, shoulderW + 0.1, [[0.15, 0.1], [0.15, -1.6], [-0.4, -2.0]], 8), M.concrete, true, true);
        } else if (kind === 'tunnel') {
          add(sweepVar(track, a, b, side, shoulderW + 0.1, [[0, 0], [0.1, 5.4], [-1.5, 7.2], [-(hwA + shoulderW + 0.1), 7.9]], 6), M.concrete, true, true);
          add(sweepVar(track, a, b, side, shoulderW + 0.1, [[0.1, 5.6], [0.1, -0.1]].map(([o, u]) => [o + 0.6, u]), 6), M.dark, true, false);
        }
        if (kind === 'gallery') {
          add(sweepVar(track, a, b, side, shoulderW + 0.1, [[0.5, 6.4], [-(hwA * 2 + shoulderW * 2 + 0.6), 6.4], [-(hwA * 2 + shoulderW * 2 + 0.6), 7.2], [0.7, 7.2]], 6), M.concrete, true, true);
          const bt = new Batch();
          for (let i = a; i <= b; i += 6) { const k = ((i % n) + n) % n, d = side * (hwMax(k) + shoulderW + 0.45); bt.add('std', colorize(new THREE.BoxGeometry(0.6, 6.4, 0.9), 0xb8b8b4), mat4(track.px[k] + track.rx[k] * d, track.py[k] + track.ry[k] * d + 3.2, track.pz[k] + track.rz[k] * d, track.head[k])); }
          bt.build(PM, group);
        }
        if (kind === 'tunnel' && side > 0) {
          const bt = new Batch();
          for (let i = a; i <= b; i += 5) { const k = ((i % n) + n) % n; bt.add('emit', colorize(new THREE.BoxGeometry(0.5, 0.06, 3.2), 0xfff2d8), mat4(track.px[k], track.py[k] + 7.85, track.pz[k], track.head[k])); }
          bt.build(PM, group);
        }
        if (kind === 'bridge' && side > 0) {
          const bt = new Batch();
          for (let i = a; i <= b; i += 20) { const k = ((i % n) + n) % n; const ground = Math.min(track.py[k] - 2, env.terrain.sea ? env.terrain.seaY : track.py[k] - 16); const h = track.py[k] - 2 - ground + 8; bt.add('std', colorize(new THREE.BoxGeometry(3.2, h, 3.2), 0xa8a8a4), mat4(track.px[k], ground - 8 + h / 2, track.pz[k], track.head[k])); }
          bt.build(PM, group);
        }
      };
      for (let i = i0 + 1; i <= i1; i++) { const kk = kindAt(i); if (kk !== cur || i === i1) { flush(runStart, i, cur); runStart = i; cur = kk; } }
    }
    // lamps (props), at night with light pools
    const bt = new Batch();
    if (lampsOn) {
      for (let i = i0; i < i1; i += Math.round(lampEvery / STEP)) {
        const k = ((i % n) + n) % n; if (tunnelAt(k) || bridgeAt(k) && env.city !== 'downtown') continue;
        const side = (Math.floor(i / Math.round(lampEvery / STEP)) % 2) ? 1 : -1;
        const d = side * (hwMax(k) + shoulderW + 1.0);
        const x = track.px[k] + track.rx[k] * d, z = track.pz[k] + track.rz[k] * d, y = track.py[k] + track.ry[k] * d;
        const m = mat4(x, y, z, track.head[k] + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
        if (env.city === 'industrial') P.sodium(bt, m, rnd); else P.lamp(bt, m, rnd, { col: lampCol });
      }
    }
    // light pools on the road under every lamp
    if (night && bt.lights.length) {
      const pb = new Batch();
      for (const L of bt.lights) {
        const p = new THREE.Vector3().setFromMatrixPosition(L.m);
        const pr = track.project(p.x, p.z, -1);
        const f = track.frame(pr.s), y = f.py + f.ry * clamp(pr.d, -f.hw, f.hw) + 0.06;
        const g = new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2); colorize(g, L.col);
        pb.add('pool', g, mat4(p.x, y, p.z));
      }
      pb.build(PM, group, { castShadow: false, layer1: false });
    }
    bt.build(PM, group);
    // chunk bounds
    const mid = ((Math.floor((i0 + i1) / 2) % n) + n) % n;
    group.userData.center = new THREE.Vector3(track.px[mid], track.py[mid], track.pz[mid]);
    group.userData.radius = CH * STEP * 0.6 + 40;
    group.userData.i0 = i0; group.userData.i1 = i1;
    scene.add(group); world.chunks.push(group);
  }
  // per-chunk scenery batches (attached to the same chunk groups)
  const sceneryOf = (i) => world.chunks[Math.min(world.chunks.length - 1, Math.floor((((i % n) + n) % n) / CH))];

  // ---- ramps ----
  for (const r of track.ramps) {
    const g = rampGeo(track, r);
    const me = new THREE.Mesh(g.top, M.ramp); me.castShadow = true; me.receiveShadow = true; me.layers.enable(1);
    const sd = new THREE.Mesh(g.sides, M.stripe); sd.castShadow = true; sd.receiveShadow = true;
    const ch = sceneryOf(Math.floor(r.s0 / STEP)); ch.add(me, sd);
  }
  // ---- dividers ----
  for (const dv of track.dividers) {
    const i0 = Math.floor(dv.s0 / STEP), i1 = Math.floor(dv.s1 / STEP);
    for (let a = i0; a < i1; a += CH) {
      const b = Math.min(i1, a + CH);
      const ch = sceneryOf(a);
      const prof = dv.kind === 'block' ? [[-dv.hw, 0], [-dv.hw, 0.3], [dv.hw, 0.3], [dv.hw, 0]] : [[-dv.hw, 0], [-dv.hw + 0.1, 0.1], [-dv.hw + 0.25, 0.4], [-dv.hw + 0.4, 1.05], [dv.hw - 0.4, 1.05], [dv.hw - 0.25, 0.4], [dv.hw - 0.1, 0.1], [dv.hw, 0]];
      const g = sweepAbs(track, a, b, dv.dc, prof, 4);
      const me = new THREE.Mesh(g, M.concrete); me.castShadow = true; me.receiveShadow = true; me.layers.enable(1); ch.add(me);
      if (dv.kind === 'block') {
        const bt = new Batch();
        for (let i = a; i < b; i += 10) {
          const k = ((i % n) + n) % n; const p = track.toWorld(i * STEP, dv.dc, 0.3);
          const m = mat4(p.x, p.y, p.z, track.head[k]);
          const pick = env.props.includes('palm') ? 'palm' : env.props.includes('pine') ? 'pine' : env.city === 'neon' ? 'neonsign' : 'tree';
          if (pick === 'neonsign') P.neonsign(bt, m, rnd, { y: 5, w: 6 }); else P[pick](bt, m, rnd, { snowy: env.snow });
        }
        bt.build(PM, ch);
      }
    }
  }
  // ---- obstacles: solids (static) and breakables (instanced, can vanish) ----
  world.breakables = buildObstacles(track, scene, M, sceneryOf);

  // ---- start / finish gantries ----
  const gantry = (s, text, sideText) => {
    const f = track.frame(s), hw = f.hw + 2.2;
    const g = new THREE.Group();
    const postM = new THREE.MeshStandardMaterial({ color: 0x1c1d22, metalness: 0.7, roughness: 0.35 });
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9, 0.9), postM); p.position.set(sd * hw, 4.5, 0); p.castShadow = true; g.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.9, 2.2, 0.8), postM); beam.position.y = 9.6; beam.castShadow = true; g.add(beam);
    const bm = new THREE.MeshStandardMaterial({ map: bannerTex(text), emissive: 0xffffff, emissiveMap: bannerTex(text), emissiveIntensity: night ? 1.3 : 0.35 });
    for (const fz of [0.41, -0.41]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 1.9), bm); b.position.set(0, 9.6, fz); if (fz < 0) b.rotation.y = Math.PI; g.add(b); }
    g.position.set(f.px, f.py, f.pz); g.rotation.y = Math.atan2(f.tx, f.tz);
    scene.add(g);
    const line = strip(track, Math.floor(s / STEP), Math.floor(s / STEP) + 1, -f.hw, f.hw, 0.035, 0, 8, 2, 1);
    const lm = new THREE.Mesh(line, new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.6 })); lm.receiveShadow = true; scene.add(lm);
  };
  gantry(track.closed ? 0 : track.startS + 8, 'OVERDRIVE X');
  if (!track.closed) gantry(track.finishS, 'ZIEL');

  // ---- terrain ----
  world.heightAt = makeHeightFn(track, env, dist);
  buildTerrain(world, track, env, M, dist);
  // ---- water ----
  if (env.terrain.sea) {
    const wn = waterNormal(); wn.repeat.set(220, 220);
    const wm = new THREE.MeshStandardMaterial({ color: env.terrain.seaCol, roughness: 0.06, metalness: 0.05, normalMap: wn, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 1.25 });
    const b = track.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2), wm);
    water.position.set(cx, env.terrain.seaY, cz); water.receiveShadow = true; water.layers.enable(1);
    scene.add(water); world.water = water;
  }
  // ---- distant mountains ----
  if (env.mountains) buildMountains(world, track, env, rnd);
  // ---- buildings and props ----
  scatter(world, track, env, PM, dist, rnd, density, sceneryOf);

  world.buildMs = Math.round(performance.now() - t0);
  return world;
}

// sweep with the profile offset relative to each sample's own half width (+ extra)
function sweepVar(track, i0, i1, side, extra, profile, uScale = 4) {
  const n = track.n, pos = [], uv = [], idx = [], np = profile.length;
  let cnt = 0;
  for (let i = i0; i <= i1; i++) {
    const k = ((i % n) + n) % n, base = track.hw[k] + extra;
    for (let j = 0; j < np; j++) {
      const [o, u] = profile[j], d = side * (base + o);
      pos.push(track.px[k] + track.rx[k] * d, track.py[k] + track.ry[k] * d + u, track.pz[k] + track.rz[k] * d);
      uv.push(i * STEP / uScale, j / (np - 1));
    }
    cnt++;
  }
  for (let a = 0; a < cnt - 1; a++) for (let j = 0; j < np - 1; j++) {
    const p0 = a * np + j, p1 = (a + 1) * np + j;
    if (side > 0) idx.push(p0, p1, p0 + 1, p1, p1 + 1, p0 + 1); else idx.push(p0, p0 + 1, p1, p1, p0 + 1, p1 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// sweep around an absolute lateral centre (dividers)
function sweepAbs(track, i0, i1, dc, profile, uScale) {
  const n = track.n, pos = [], uv = [], idx = [], np = profile.length;
  let cnt = 0;
  for (let i = i0; i <= i1; i++) {
    const k = ((i % n) + n) % n;
    for (let j = 0; j < np; j++) { const [o, u] = profile[j], d = dc + o; pos.push(track.px[k] + track.rx[k] * d, track.py[k] + track.ry[k] * d + u, track.pz[k] + track.rz[k] * d); uv.push(i * STEP / uScale, j / (np - 1)); }
    cnt++;
  }
  for (let a = 0; a < cnt - 1; a++) for (let j = 0; j < np - 1; j++) { const p0 = a * np + j, p1 = (a + 1) * np + j; idx.push(p0, p0 + 1, p1, p1, p0 + 1, p1 + 1); }
  // end caps
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function rampGeo(track, r) {
  const nu = 24, nv = 6, len = r.s1 - r.s0;
  const top = [], tuv = [], tidx = [];
  const S = {};
  const pt = (s, d, h) => track.toWorld(s, d, h);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const s = r.s0 + len * i / nu, d = lerp(r.d0 + 0.05, r.d1 - 0.05, j / nv);
    const h = track.surface(s, d, S).h;
    const p = pt(s, d, h + 0.03); top.push(p.x, p.y, p.z); tuv.push(j / nv, i / nu * len / 8);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = (i + 1) * (nv + 1) + j; tidx.push(a, a + 1, b, a + 1, b + 1, b); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2)); tg.setIndex(tidx); tg.computeVertexNormals();
  // sides: left, right and the drop at the end
  const sp = [], su = [], si = [];
  const quad = (a, b, c, d, uw) => { const o = sp.length / 3; for (const p of [a, b, c, d]) sp.push(p.x, p.y, p.z); su.push(0, 0, uw, 0, uw, 1, 0, 1); si.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const [dd, flip] of [[r.d0 + 0.05, true], [r.d1 - 0.05, false]]) for (let i = 0; i < nu; i++) {
    const sA = r.s0 + len * i / nu, sB = r.s0 + len * (i + 1) / nu;
    const hA = track.surface(sA, dd, S).h, hB = track.surface(sB, dd, S).h;
    const a = pt(sA, dd, 0), b = pt(sB, dd, 0), c = pt(sB, dd, hB + 0.03), d = pt(sA, dd, hA + 0.03);
    if (flip) quad(b, a, d, c, 1); else quad(a, b, c, d, 1);
  }
  for (let j = 0; j < nv; j++) {
    const dA = lerp(r.d0 + 0.05, r.d1 - 0.05, j / nv), dB = lerp(r.d0 + 0.05, r.d1 - 0.05, (j + 1) / nv);
    const hA = track.surface(r.s1 - 0.01, dA, S).h, hB = track.surface(r.s1 - 0.01, dB, S).h;
    quad(pt(r.s1, dB, 0), pt(r.s1, dA, 0), pt(r.s1, dA, hA + 0.03), pt(r.s1, dB, hB + 0.03), 1);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); sg.setIndex(si); sg.computeVertexNormals();
  return { top: tg, sides: sg };
}

function buildObstacles(track, scene, M, sceneryOf) {
  const kinds = { crate: [], cone: [], fence: [], pillar: [], block: [], cushion: [] };
  for (const o of track.obstacles) kinds[o.kind]?.push(o);
  const info = new Map();
  const geos = {
    crate: new THREE.BoxGeometry(1.5, 1.5, 1.5).translate(0, 0.75, 0),
    cone: new THREE.ConeGeometry(0.32, 0.85, 12).translate(0, 0.425, 0),
    fence: new THREE.BoxGeometry(2.1, 1.3, 0.12).translate(0, 0.65, 0),
    pillar: new THREE.CylinderGeometry(1.2, 1.3, 9, 20).translate(0, 4.5, 0),
    block: new THREE.BoxGeometry(2.8, 1.1, 1.6).translate(0, 0.55, 0),
    cushion: new THREE.CylinderGeometry(1, 1, 1.1, 16).translate(0, 0.55, 0),
  };
  const mats = {
    crate: new THREE.MeshStandardMaterial({ color: 0xa6773f, roughness: 0.85 }),
    cone: new THREE.MeshStandardMaterial({ color: 0xff6a10, roughness: 0.6 }),
    fence: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.7, map: stripeTex('#e8e8e8', '#c8102e') }),
    pillar: M.concrete,
    block: new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.7 }),
    cushion: new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.55 }),
  };
  const colors = { crate: 0xa6773f, cone: 0xff6a10, fence: 0xd8d2c4, pillar: 0xaaaaaa, block: 0xffc21a, cushion: 0xffc21a };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1);
  const out = { meshes: {}, info };
  for (const [kind, list] of Object.entries(kinds)) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(geos[kind], mats[kind], list.length);
    im.castShadow = true; im.receiveShadow = true;
    list.forEach((o, k) => {
      const p = track.toWorld(o.s, o.d, 0), f = track.frame(o.s);
      e.set(0, Math.atan2(f.tx, f.tz) + (kind === 'crate' ? (o.id % 7) * 0.4 : 0), 0); q.setFromEuler(e);
      const sc = kind === 'cushion' ? new THREE.Vector3(o.r, 1, o.r) : s1;
      m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, sc); im.setMatrixAt(k, m4);
      info.set(o.id, { mesh: im, k, matrix: m4.clone(), color: colors[kind], kind });
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    scene.add(im);
    out.meshes[kind] = im;
  }
  out.hide = (id) => { const it = info.get(id); if (!it) return; it.mesh.setMatrixAt(it.k, new THREE.Matrix4().makeScale(0, 0, 0)); it.mesh.instanceMatrix.needsUpdate = true; };
  out.show = (id) => { const it = info.get(id); if (!it) return; it.mesh.setMatrixAt(it.k, it.matrix); it.mesh.instanceMatrix.needsUpdate = true; };
  return out;
}

function natural(env, x, z, base, dd, hw, seaY) {
  const T = env.terrain, H = T.hills || 0;
  switch (T.style) {
    case 'flat': {
      let h = base - 0.9 + (noise2(x / 60, z / 60, 3) - 0.5) * 0.5;
      if (T.sea) { const c = fbm(x / 900, z / 900, 3, 11); const k = smoothstep(0.47, 0.4, c) * smoothstep(hw + 40, hw + 140, dd); h = lerp(h, seaY - 6, k); }
      return h;
    }
    case 'hills': {
      let h = base - 1 + (fbm(x / 420, z / 420, 4, 5) - 0.42) * H * 2.2 * smoothstep(hw + 10, hw + 260, dd);
      h += ridged(x / 900, z / 900, 3, 9) * H * 1.5 * smoothstep(400, 900, dd);
      if (T.sea) { const c = fbm(x / 1100, z / 1100, 3, 21); const k = smoothstep(0.45, 0.36, c) * smoothstep(hw + 40, hw + 180, dd); h = lerp(h, seaY - 8, k); }
      return h;
    }
    case 'coast': {
      let h = base - 1 + (fbm(x / 380, z / 380, 4, 7) - 0.35) * H * 1.8 * smoothstep(hw + 8, hw + 200, dd);
      const c = fbm(x / 1000, z / 1000, 3, 13);
      const k = smoothstep(0.5, 0.4, c) * smoothstep(hw + 30, hw + 160, dd);
      return lerp(h, seaY - 14, k);
    }
    case 'canyon': {
      const wall = smoothstep(hw + 10, hw + 55, dd) * (0.55 + 0.45 * fbm(x / 220, z / 220, 3, 3));
      return base - 1 + H * wall * 1.2 + (fbm(x / 90, z / 90, 3, 4) - 0.5) * 6 * smoothstep(hw + 4, hw + 30, dd);
    }
    case 'alpine': {
      const k = Math.pow(smoothstep(hw + 8, 520, dd), 1.25);
      return base - 1 + H * k * (0.45 + ridged(x / 650, z / 650, 4, 6)) * 1.7 + (fbm(x / 70, z / 70, 3, 2) - 0.5) * 5 * smoothstep(hw + 4, hw + 40, dd);
    }
    case 'island': {
      let h = base - 1 + (fbm(x / 300, z / 300, 4, 8) - 0.4) * H * 1.4 * smoothstep(hw + 15, hw + 240, dd);
      const k = smoothstep(hw + 90, hw + 380, dd) * (0.55 + 0.45 * smoothstep(0.55, 0.4, fbm(x / 800, z / 800, 3, 17)));
      return lerp(h, seaY - 10, clamp(k, 0, 1));
    }
  }
  return base - 1;
}

// ground height anywhere: follows the road near it, the landscape style further away
function makeHeightFn(track, env, dist) {
  const T = env.terrain, seaY = T.sea ? T.seaY : -1e4;
  const blendW = T.style === 'canyon' ? 30 : T.style === 'flat' ? 20 : 60;
  return (x, z) => {
    const i = dist.nearest(x, z);
    if (i < 0) return T.sea ? seaY - 10 : track.bounds.minY - 2;
    const tx2 = track.tx[i], tz2 = track.tz[i], tl = Math.hypot(tx2, tz2) || 1;
    const dx = x - track.px[i], dz = z - track.pz[i];
    const d = (-dx * tz2 + dz * tx2) / tl, along = (dx * tx2 + dz * tz2) / tl;
    const dd = Math.hypot(d, Math.max(0, Math.abs(along) - 1));
    const hw = track.hw[i];
    const edgeH = track.py[i] + track.ry[i] * clamp(d, -hw, hw);
    const bridge = track.isIn(track.bridges, i * STEP);
    let nearH = edgeH - (bridge ? (T.sea ? 0 : 16) : 1.1);
    if (bridge && T.sea) nearH = seaY - 6;
    const nat = natural(env, x, z, track.py[i], dd, hw, seaY);
    const bl = smoothstep(hw + 4, hw + 4 + blendW, dd);
    let h = lerp(nearH, bridge ? Math.min(nat, nearH) : nat, bl);
    if (dd < hw + 3.5) h = Math.min(h, edgeH - (bridge ? 14 : 0.9));
    return h;
  };
}

function buildTerrain(world, track, env, M, dist) {
  const T = env.terrain, seaY = T.sea ? T.seaY : -1e4;
  const tile = 512, res = 8, nv = tile / res + 1;
  const b = track.bounds, margin = 800;
  const cBase = new THREE.Color(T.base), cGreen = new THREE.Color(T.green), cRock = new THREE.Color(T.rock), cSand = new THREE.Color(0xd8c49a), cSnow = new THREE.Color(0xf4f7fb), c = new THREE.Color();
  for (let tx = Math.floor((b.minX - margin) / tile); tx <= Math.floor((b.maxX + margin) / tile); tx++) {
    for (let tz = Math.floor((b.minZ - margin) / tile); tz <= Math.floor((b.maxZ + margin) / tile); tz++) {
      const x0 = tx * tile, z0 = tz * tile;
      // skip tiles far from the track
      if (dist.d(x0 + tile / 2, z0 + tile / 2) > 900) continue;
      const g = new THREE.PlaneGeometry(tile, tile, nv - 1, nv - 1).rotateX(-Math.PI / 2);
      const p = g.attributes.position, uv = g.attributes.uv, cols = new Float32Array(p.count * 3);
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k) + x0 + tile / 2, z = p.getZ(k) + z0 + tile / 2;
        const h = world.heightAt(x, z);
        p.setY(k, h);
        uv.setXY(k, x / 7, z / 7);
      }
      g.computeVertexNormals();
      const nrm = g.attributes.normal;
      for (let k = 0; k < p.count; k++) {
        const ny = nrm.getY(k), h = p.getY(k);
        const slope = 1 - ny;
        if (T.style === 'alpine') { c.copy(cSnow); if (slope > 0.32) c.lerp(cRock, smoothstep(0.32, 0.5, slope)); }
        else if (T.style === 'canyon') {
          // layered rock strata on the walls, sand on the flats
          const px2 = p.getX(k) + x0 + tile / 2, pz2 = p.getZ(k) + z0 + tile / 2;
          const band = 0.5 + 0.5 * Math.sin(h * 0.42 + noise2(px2 / 60, pz2 / 60, 7) * 4);
          c.copy(cBase).lerp(cRock, smoothstep(0.12, 0.35, slope));
          c.multiplyScalar(0.78 + 0.32 * band * smoothstep(0.1, 0.3, slope) + (1 - smoothstep(0.1, 0.3, slope)) * 0.22);
        }
        else { c.copy(cGreen).lerp(cBase, 0.25 + 0.3 * noise2(p.getX(k) / 80, p.getZ(k) / 80, 3)); c.lerp(cRock, smoothstep(0.25, 0.5, slope)); }
        if (T.sea && h < seaY + 2.5) c.lerp(cSand, smoothstep(seaY + 2.5, seaY + 0.5, h));
        cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      const mesh = new THREE.Mesh(g, M.terrain);
      mesh.position.set(x0 + tile / 2, 0, z0 + tile / 2);
      // positions were absolute in x/z after the shift above? PlaneGeometry is centred, mesh offsets it.
      mesh.receiveShadow = true; mesh.layers.enable(1);
      mesh.userData.center = new THREE.Vector3(x0 + tile / 2, 0, z0 + tile / 2); mesh.userData.radius = tile * 0.75;
      world.scene.add(mesh); world.tiles.push(mesh);
    }
  }
}

function buildMountains(world, track, env, rnd) {
  const b = track.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const R = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 2600;
  const seg = 220, pos = [], col = [], idx = [];
  const base = new THREE.Color(env.mountains.col), snow = new THREE.Color(0xf6f9fc), c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2;
    const hgt = env.mountains.h * (0.35 + ridged(Math.cos(a) * 3 + 10, Math.sin(a) * 3 + 10, 5, 4) * 0.9);
    const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, x2 = cx + Math.cos(a) * (R + 600), z2 = cz + Math.sin(a) * (R + 600);
    pos.push(x, b.minY - 60, z, x2, b.minY + hgt, z2);
    c.copy(base).multiplyScalar(0.75); col.push(c.r, c.g, c.b);
    c.copy(base); if (env.mountains.snowy) c.lerp(snow, 0.85); col.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.layers.enable(1);
  world.scene.add(mesh);
  if (env.mountains.volcano) {
    const v = new THREE.Mesh(new THREE.ConeGeometry(900, 1100, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }));
    v.position.set(cx + R * 0.7, b.minY + 400, cz - R * 0.7); world.scene.add(v);
  }
}

// buildings and props along the road and further out
function scatter(world, track, env, PM, dist, rnd, density, sceneryOf) {
  const n = track.n;
  const batches = new Map();
  const bOf = (i) => { const ch = sceneryOf(i); let b = batches.get(ch); if (!b) batches.set(ch, (b = new Batch())); return b; };
  const okAt = (x, z, need) => { const i = dist.nearest(x, z); if (i < 0) return true; return dist.d(x, z) > track.hw[i] + need; };
  const city = env.city;
  // rows of buildings along both sides
  const style = { villas: ['villa'], neon: ['neon', 'office', 'glass'], downtown: ['glass', 'office', 'brick'], industrial: ['industrial'], chalets: [], castle: [], huts: [], none: [] }[city] || [];
  const tints = { villa: [0xffffff, 0xf3e3c3, 0xf6d2b8, 0xe9e2f0, 0xd8ecf0], neon: [0xffffff, 0xd8d8f0], office: [0xffffff, 0xe0e0e0, 0xd8d0c4], glass: [0xffffff, 0xd0e4f0, 0xc8d8c8], brick: [0xffffff, 0xe0c8c0], industrial: [0xffffff, 0xc8d0d8, 0xe0d0c0] };
  if (style.length) {
    for (const side of [-1, 1]) {
      let s = rnd() * 20;
      while (s < track.len - 10) {
        const i = Math.floor(s / STEP) % n;
        if (track.isIn(track.tunnels, s) || track.isIn(track.bridges, s)) { s += 30; continue; }
        const st = style[Math.floor(rnd() * style.length)];
        const w = city === 'industrial' ? 30 + rnd() * 40 : 14 + rnd() * 22, depth = city === 'industrial' ? 25 + rnd() * 25 : 14 + rnd() * 18;
        const hgt = city === 'villas' ? 7 + rnd() * 8 : city === 'industrial' ? 10 + rnd() * 8 : city === 'neon' ? 25 + rnd() * 70 : 18 + rnd() * 60;
        const set = city === 'villas' ? 6 + rnd() * 6 : 7 + rnd() * 5;
        const d = side * (track.hw[i] + 1.5 + set + depth / 2);
        const f = track.frame(s + w / 2);
        const x = f.px + f.rx * d, z = f.pz + f.rz * d;
        const ang = Math.atan2(f.tx, f.tz);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        let ok = true;
        // corners: lx across the road (local x), lz along it (local z)
        for (const [lx, lz] of [[-depth / 2, -w / 2], [depth / 2, -w / 2], [depth / 2, w / 2], [-depth / 2, w / 2], [0, 0]]) {
          if (!okAt(x + lx * ca + lz * sa, z - lx * sa + lz * ca, 5)) { ok = false; break; }
        }
        if (ok && rnd() < 0.92 * Math.min(1, density + 0.2)) {
          const tint = tints[st][Math.floor(rnd() * tints[st].length)];
          const gy = Math.min(f.py - 1.0, world.heightAt(x, z));
          building(bOf(i), mat4(x, gy, z, ang), depth, w, hgt + (f.py - 1 - gy), st, tint, rnd);
          // neon signs on the road-facing wall
          if (city === 'neon' && rnd() < 0.7) { const sd = side * (track.hw[i] + 1.5 + set - 0.2); const p2 = track.toWorld(s + w / 2, sd, 0); P.neonsign(bOf(i), mat4(p2.x, f.py, p2.z, ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2)), rnd, { y: 5 + rnd() * 10, w: 5 + rnd() * 4, wall: true }); }
        }
        s += w + (city === 'villas' ? 6 + rnd() * 18 : 3 + rnd() * 8) / Math.max(0.4, density);
      }
    }
  }
  // props along the road
  const pool = env.props;
  const every = 26 / Math.max(0.3, density);
  for (let s = 10; s < track.len - 10; s += every * (0.5 + rnd())) {
    if (track.isIn(track.tunnels, s)) continue;
    const kind = pool[Math.floor(rnd() * pool.length)];
    if (['lamp', 'sodium', 'neonsign'].includes(kind) && kind !== 'neonsign') continue;
    const side = rnd() < 0.5 ? -1 : 1;
    const i = Math.floor(s / STEP) % n;
    const near = ['billboard', 'umbrella', 'pole', 'trafficlight'].includes(kind);
    const off = near ? 3 + rnd() * 3 : 6 + rnd() * (style.length ? 6 : 50);
    const d = side * (track.hw[i] + 1.5 + off);
    const f = track.frame(s), x = f.px + f.rx * d, z = f.pz + f.rz * d;
    if (!okAt(x, z, near ? 3 : 4)) continue;
    const y = near ? f.py + f.ry * clamp(d, -f.hw, f.hw) : world.heightAt(x, z) - 0.2;
    const ang = Math.atan2(f.tx, f.tz);
    const m = mat4(x, y, z, kind === 'billboard' ? ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2) : rnd() * 6.28);
    const b = bOf(i);
    if (kind === 'mesa') { if (rnd() < 0.3) { const d2 = side * (track.hw[i] + 120 + rnd() * 300); const x2 = f.px + f.rx * d2, z2 = f.pz + f.rz * d2; if (okAt(x2, z2, 80)) P.mesa(b, mat4(x2, f.py - 6, z2), rnd); } continue; }
    if (kind === 'crane' || kind === 'tank') { if (rnd() < 0.35) { const d2 = side * (track.hw[i] + 30 + rnd() * 40); const x2 = f.px + f.rx * d2, z2 = f.pz + f.rz * d2; if (okAt(x2, z2, 26)) P[kind](b, mat4(x2, f.py - 1, z2, ang + Math.PI / 2), rnd); } continue; }
    if (kind === 'container') { const d2 = side * (track.hw[i] + 10 + rnd() * 25); const x2 = f.px + f.rx * d2, z2 = f.pz + f.rz * d2; if (okAt(x2, z2, 9)) P.container(b, mat4(x2, f.py - 1, z2, ang + (rnd() < 0.5 ? 0 : Math.PI / 2)), rnd); continue; }
    if (kind === 'stonewall') { P.stonewall(b, mat4(x, y, z, ang), rnd); continue; }
    if (kind === 'lift' || kind === 'pylon') { if (rnd() < 0.3) P[kind](b, m, rnd); continue; }
    if (kind === 'sheep') { for (let k = 0; k < 4; k++) P.sheep(b, mat4(x + (rnd() - 0.5) * 12, y + 0.8, z + (rnd() - 0.5) * 12, rnd() * 6), rnd); continue; }
    if (kind === 'neonsign') { P.neonsign(b, mat4(x, y, z, ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2)), rnd); continue; }
    P[kind]?.(b, m, rnd, { snowy: env.snow });
  }
  // houses for the countryside styles
  if (['chalets', 'castle', 'huts'].includes(city)) {
    const cnt = Math.round(track.len / 260 * density);
    for (let k = 0; k < cnt; k++) {
      const s = rnd() * track.len, i = Math.floor(s / STEP) % n, side = rnd() < 0.5 ? -1 : 1;
      const d = side * (track.hw[i] + 18 + rnd() * 60);
      const f = track.frame(s), x = f.px + f.rx * d, z = f.pz + f.rz * d;
      if (!okAt(x, z, 14)) continue;
      const fn = city === 'chalets' ? 'chalet' : city === 'huts' ? 'hut' : (k % 6 === 0 ? 'castle' : 'chalet');
      P[fn](bOf(i), mat4(x, f.py - 1.2, z, Math.atan2(f.tx, f.tz)), rnd);
    }
  }
  for (const [ch, b] of batches) b.build(PM, ch);
  // skyline far away
  if (city === 'downtown' || city === 'neon') {
    const b = track.bounds, cnt = Math.round(160 * density);
    const fb = new Batch();
    for (let k = 0; k < cnt; k++) {
      const x = lerp(b.minX - 700, b.maxX + 700, rnd()), z = lerp(b.minZ - 700, b.maxZ + 700, rnd());
      const dd = dist.d(x, z);
      if (dd < 110 || dd > 900) continue;
      const i = dist.nearest(x, z);
      const st = city === 'neon' ? (rnd() < 0.6 ? 'neon' : 'glass') : (rnd() < 0.6 ? 'glass' : 'office');
      building(fb, mat4(x, track.py[Math.max(0, i)] - 2, z, rnd() * 6.28), 22 + rnd() * 30, 22 + rnd() * 30, 60 + rnd() * 200, st, 0xffffff, rnd, { rooftop: false });
      if (city === 'neon' && rnd() < 0.3) P.holo(fb, mat4(x, track.py[Math.max(0, i)] + 70 + rnd() * 80, z), rnd);
    }
    const g = new THREE.Group(); fb.build(PM, g, { castShadow: false });
    world.scene.add(g);
  }
}

// keep far chunks hidden, the sky centred and the shadow box on the player
export function updateWorld(world, dt, camera, focus) {
  const dd = world.q.drawDist || 1600;
  for (const g of world.chunks) { const c = g.userData.center; g.visible = c.distanceTo(camera.position) < dd + g.userData.radius; }
  for (const t of world.tiles) t.visible = t.userData.center.distanceTo(camera.position) < dd + 900;
  if (world.sky) world.sky.position.copy(camera.position);
  if (world.clouds) { world.clouds.position.copy(camera.position); world.clouds.position.y -= 200; world.clouds.rotation.y += dt * 0.004; }
  if (world.water) { const m = world.water.material; if (m.normalMap) { m.normalMap.offset.x += dt * 0.004; m.normalMap.offset.y += dt * 0.0025; } }
  if (focus && world.sun) {
    world.sun.target.position.copy(focus);
    world.sun.position.copy(focus).addScaledVector(world.sunDir, 400);
    world.sun.target.updateMatrixWorld();
  }
}

export function disposeWorld(world) {
  world.scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose?.(); }
  });
  world.envRT?.dispose();
}
