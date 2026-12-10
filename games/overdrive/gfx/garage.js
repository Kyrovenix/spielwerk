// The showroom behind the menus: a dark studio with a mirror floor, a glowing turntable and
// softbox lights that draw long highlights on the paint.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { buildCar, setCarPaint, disposeCar } from './carmodel.js';
import { particleTex } from './textures.js';
import { clamp, damp } from '../util.js';

const STUDIO_ENV = { exposure: 0.95, bloom: 0.28, bloomThr: 0.92, grade: { sat: 1.05, con: 1.06, warm: 0 } };

export class Garage {
  constructor(renderer, quality, accent = '#ff3b1f') {
    this.R = renderer; this.q = quality;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060a);
    scene.fog = new THREE.Fog(0x05060a, 18, 46);
    // studio environment for reflections: softboxes over a dark room
    {
      const es = new THREE.Scene();
      es.background = new THREE.Color(0x020203);
      const panel = (w, h, x, y, z, int, col = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(int), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.5, 0); es.add(m); };
      for (const z of [-2.6, 0, 2.6]) panel(11, 0.45, 0, 7, z, 3.4);
      panel(0.6, 9, -7, 4, -1.5, 2); panel(0.6, 9, -7, 4, 1.5, 2); panel(0.6, 9, 7, 4, -1.5, 2); panel(0.6, 9, 7, 4, 1.5, 2); panel(12, 1.2, 0, 3, -9, 1.2, 0xbfd8ff); panel(12, 1.2, 0, 3, 9, 1.2, 0xffe0c0);
      panel(30, 0.25, 0, 1.2, -14, 3, accent); panel(30, 0.25, 0, 1.2, 14, 3, 0x3fb6ff);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x08090c })); es.add(floor);
      const pm = new THREE.PMREMGenerator(renderer.r);
      this.envRT = pm.fromScene(es, 0.03); pm.dispose();
      scene.environment = this.envRT.texture;
    }
    // mirror floor under a translucent glossy layer
    const mirror = new Reflector(new THREE.CircleGeometry(40, 64), { textureWidth: 1024, textureHeight: 1024, color: 0x777a80, clipBias: 0.003 });
    mirror.rotation.x = -Math.PI / 2; mirror.position.y = -0.002;
    scene.add(mirror); this.mirror = mirror;
    const gl = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, 'rgba(6,7,10,0.55)'); g.addColorStop(0.35, 'rgba(6,7,10,0.7)'); g.addColorStop(1, 'rgba(6,7,10,0.97)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return c; })());
    const gloss = new THREE.Mesh(new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gl, transparent: true, roughness: 0.3, metalness: 0.2, color: 0xffffff, depthWrite: false }));
    gloss.position.y = 0.001; scene.add(gloss);
    // turntable
    const tt = new THREE.Group(); this.turn = tt; scene.add(tt);
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.4, 0.08, 96), new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.85, roughness: 0.28 }));
    disk.position.y = 0.04; disk.receiveShadow = true; tt.add(disk);
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(3.5) });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.36, 0.025, 8, 160).rotateX(Math.PI / 2), this.ringMat); ring.position.y = 0.08; scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.012, 6, 200).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3fb6ff).multiplyScalar(2) })); ring2.position.y = 0.01; scene.add(ring2);
    // back wall with light strips
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 14, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.9, side: THREE.BackSide }));
    wall.position.y = 7; scene.add(wall);
    for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.TorusGeometry(23.8, 0.03, 4, 200).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(k === 1 ? accent : 0x9fb4d8).multiplyScalar(k === 1 ? 2.5 : 1.2) })); s.position.y = 1.2 + k * 2.2; scene.add(s); }
    // lights
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-4, 9, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 }); key.shadow.bias = -0.0004; key.shadow.radius = 3;
    scene.add(key);
    key.intensity = 3.2;
    const fill = new THREE.DirectionalLight(0xdfe8ff, 1.1); fill.position.set(6, 4, 9); scene.add(fill);
    const rimA = new THREE.SpotLight(new THREE.Color(accent), 12, 30, 0.45, 0.7, 1.5); rimA.position.set(6, 3, -6); scene.add(rimA);
    const rimB = new THREE.SpotLight(0x3fb6ff, 8, 30, 0.45, 0.7, 1.5); rimB.position.set(-6, 3, -5); scene.add(rimB);
    scene.add(new THREE.HemisphereLight(0x9aa8c8, 0x141418, 0.6));
    // dust motes
    const pts = new Float32Array(600 * 3); for (let i = 0; i < 600; i++) { pts[i * 3] = (Math.random() - 0.5) * 30; pts[i * 3 + 1] = Math.random() * 9; pts[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.motes = new THREE.Points(pg, new THREE.PointsMaterial({ map: particleTex('glow'), size: 0.06, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(this.motes);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    this.orbit = { yaw: 0.75, pitch: 0.16, dist: 9.6, tyaw: 0.75, tpitch: 0.16, tdist: 9.6, auto: true, idle: 0 };
    this.mode = 'hub'; this.offset = 0; this.toffset = 0;
    this.car = null; this.spin = 0; this.drop = 0;
    this.env = STUDIO_ENV;
  }

  setCar(def, paint) {
    if (this.car && this.carId === def.id) { setCarPaint(this.car, paint); return; }
    if (this.car) { this.turn.remove(this.car); disposeCar(this.car); }
    this.car = buildCar(def, paint, { detail: this.q.carDetail === 'medium' ? 'high' : 'ultra' });
    this.car.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    this.car.position.y = 0.08;
    this.turn.add(this.car);
    this.carId = def.id; this.drop = 1;
    this.car.userData.headMat.emissiveIntensity = 1.1; this.car.userData.tailMat.emissiveIntensity = 1.2;
    this.car.userData.blob.material.opacity = 0.9;
  }
  setPaint(p) { if (this.car) setCarPaint(this.car, p); }

  // hub: car to the right of the menu; garage: centred; paint: closer
  setMode(m) {
    this.mode = m;
    const o = this.orbit;
    if (m === 'hub') { o.tdist = 12.5; o.tpitch = 0.14; this.toffset = -0.17; o.auto = true; }
    else if (m === 'garage') { o.tdist = 13.5; o.tpitch = 0.2; this.toffset = 0.02; o.auto = true; }
    else if (m === 'paint') { o.tdist = 11.5; o.tpitch = 0.24; this.toffset = -0.2; o.auto = true; }
    else if (m === 'wheel') { o.tdist = 4.6; o.tpitch = 0.08; o.tyaw = 1.25; this.toffset = 0.2; o.auto = false; }
    else { o.tdist = 9.8; o.tpitch = 0.16; this.toffset = 0; o.auto = true; }
  }
  drag(dx, dy) { const o = this.orbit; o.tyaw -= dx * 0.008; o.tpitch = clamp(o.tpitch + dy * 0.004, 0.02, 0.6); o.auto = false; o.idle = 0; }
  zoom(dz) { const o = this.orbit; o.tdist = clamp(o.tdist + dz * 0.004, 4.5, 15); o.idle = 0; }

  update(dt) {
    const o = this.orbit;
    o.idle += dt;
    if (o.idle > 6) o.auto = true;
    if (o.auto) o.tyaw += dt * 0.12;
    o.yaw = damp(o.yaw, o.tyaw, 5, dt); o.pitch = damp(o.pitch, o.tpitch, 5, dt); o.dist = damp(o.dist, o.tdist, 4, dt);
    this.offset = damp(this.offset, this.toffset, 4, dt);
    const c = this.camera;
    // narrow or portrait frames: step back so the whole car stays in view
    const dist = o.dist * Math.max(1, Math.pow(1.6 / Math.max(0.3, this.aspect || 1.78), 0.85));
    c.position.set(Math.sin(o.yaw) * Math.cos(o.pitch) * dist, 0.9 + Math.sin(o.pitch) * dist, Math.cos(o.yaw) * Math.cos(o.pitch) * dist);
    c.lookAt(0, 0.62, 0);
    if (this.car) {
      if (this.drop > 0) { this.drop = Math.max(0, this.drop - dt * 2.4); this.car.position.y = 0.08 + this.drop * this.drop * 1.2; }
      for (const w of this.car.userData.wheels) if (w.front) w.pivot.rotation.y = this.mode === 'wheel' ? -0.35 : 0;
    }
    this.motes.rotation.y += dt * 0.01;
    this.ringMat.color.set(this.accent || '#ff3b1f').multiplyScalar(1.5 + Math.sin(performance.now() / 600) * 0.3);
  }

  render(dt) {
    const v = this.R.views[0]; if (!v) return;
    const c = this.camera;
    // shift the image so the car sits beside the menu
    const w = v.px.w, h = v.px.h;
    c.aspect = w / h; this.aspect = c.aspect;
    c.setViewOffset(w, h, this.offset * w, 0, w, h);
    c.updateProjectionMatrix();
    if (v.chain) v.chain.renderPass.camera = c;
    v.chain && (v.chain.mb.camera = c);
    this.R.setFx(v, { radial: 0, lines: 0, flash: 0, fade: 0, rain: 0 });
    this.R.render(this.scene, this.env, dt);
  }

  dispose() {
    if (this.car) disposeCar(this.car);
    this.scene.traverse((o) => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
    this.mirror.getRenderTarget?.().dispose();
    this.envRT.dispose();
  }
}
