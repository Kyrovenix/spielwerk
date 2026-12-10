// Chase camera and cinematic shots, plus the transfer of physics state onto car meshes.
import * as THREE from 'three';
import { clamp, lerp, damp, wrapAngle, noise2 } from '../util.js';

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();

// physics -> mesh
export function syncCar(mesh, car, dt) {
  const u = mesh.userData;
  mesh.position.set(car.x, car.y, car.z);
  // basis: forward along the heading, up along the (smoothed) surface normal
  _y.set(car.nx, car.ny, car.nz);
  _z.set(Math.sin(car.yaw), 0, Math.cos(car.yaw));
  _z.addScaledVector(_y, -_z.dot(_y)).normalize();
  _x.crossVectors(_y, _z).normalize();
  _m.makeBasis(_x, _y, _z);
  mesh.quaternion.setFromRotationMatrix(_m);
  _e.set(-car.pitch, 0, 0); _q.setFromEuler(_e); mesh.quaternion.multiply(_q);
  if (car.stunt) {
    if (car.stunt.kind === 'roll') { _q.setFromAxisAngle(_z.set(0, 0, 1), car.stunt.ang); }
    else _q.setFromAxisAngle(_y.set(0, 1, 0), car.stunt.ang);
    // roll around the car's centre, not its wheels
    mesh.quaternion.multiply(_q);
  }
  if (car.spin) { _q.setFromAxisAngle(_y.set(0, 1, 0), car.spin.ang * car.spin.dir); mesh.quaternion.multiply(_q); }
  if (car.wreck) { const w = car.wreck; _e.set(w.rx, w.ry, w.rz); _q.setFromEuler(_e); mesh.quaternion.multiply(_q); mesh.position.y += 0.2; }
  // lift so rolls turn around the middle of the body
  if (car.stunt && car.stunt.kind === 'roll') { _y.set(0, 0.55, 0).applyQuaternion(mesh.quaternion); mesh.position.x -= _y.x; mesh.position.y += 0.55 - _y.y; mesh.position.z -= _y.z; }
  u.body.rotation.set(car.leanPitch, 0, -car.leanRoll);
  for (const w of u.wheels) {
    w.spin.rotation.x = car.wheelSpin * w.side * (0.35 / w.r);
    if (w.front) w.pivot.rotation.y = -car.steerVis;
  }
  // contact shadow stays on the road
  const h = car.y - car.surfY;
  u.blob.position.y = 0.03 - h;
  u.blob.material.opacity = 0.85 * clamp(1 - h / 8, 0, 1);
  u.blob.visible = !car.wreck || h < 3;
  if (u.glow) u.glow.position.y = 0.04 - h;
  const ghosting = car.ghost > 0 && Math.floor(car.ghost * 10) % 2 === 0;
  mesh.visible = !car.inactive && !ghosting;
}

// ---------- chase camera ----------
const MODES = [{ d: 5.0, h: 1.5, look: 1.0 }, { d: 6.4, h: 1.95, look: 1.15 }, { d: 8.6, h: 2.7, look: 1.3 }, { d: -0.9, h: 0.95, look: 0.95, bumper: true }];
export class ChaseCam {
  constructor(camera, settings) {
    this.cam = camera; this.set = settings;
    this.mode = settings.camDefault ?? 1;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.heading = 0; this.fov = settings.fov; this.shakeT = 0; this.kick = 0; this.time = 0;
    this.snap = true; this.shot = null; this.lookBack = false;
    this.yv = 0;
  }
  impulse(k) { this.kick = Math.min(1.5, this.kick + k); }
  cycle() { this.mode = (this.mode + 1) % MODES.length; this.snap = true; }
  // cinematic: { kind, t, dur, target(car), from(car), ... }
  play(shot) { this.shot = { t: 0, ...shot }; }

  update(dt, car, world) {
    if (!(dt > 0)) dt = 1e-4;
    this.time += dt;
    const cam = this.cam, M = MODES[this.mode], set = this.set;
    if (this.shot) { if (this.updateShot(dt, car)) return; }
    const va = car.wreck ? this.heading : car.va;
    // heading of the camera lags behind the direction of travel
    const dh = wrapAngle(va - this.heading);
    this.heading = this.snap ? va : wrapAngle(this.heading + dh * (1 - Math.exp(-(car.drift ? 3.2 : 5.5) * dt)));
    const sp = clamp(car.speed / 110, 0, 1.2);
    const nitro = car.nLevel ? (car.nLevel === 3 ? 1.4 : car.nLevel === 2 ? 1.1 : 0.8) : 0;
    const back = this.lookBack ? -1 : 1;
    // the camera pulls back a little with speed and nitro (instead of lagging behind)
    this.pull = damp(this.pull || 0, sp * 0.7 + nitro * 0.9, 3, dt);
    let dist = M.d + this.pull, hgt = M.h + this.pull * 0.08;
    if (M.bumper) { dist = -0.9; hgt = 0.95; }
    const hx = Math.sin(this.heading), hz = Math.cos(this.heading);
    const tx = car.x - hx * dist * back, tz = car.z - hz * dist * back;
    // vertical: follow the car, slower in the air so jumps feel big
    const ty = car.y + hgt + (car.ground ? 0 : 0.8);
    if (this.snap) { this.pos.set(tx, ty, tz); this.snap = false; }
    else {
      const ky = M.bumper ? 1 : 1 - Math.exp(-(car.ground ? 9 : 3.5) * dt);
      this.pos.x = tx; this.pos.z = tz; this.pos.y += (ty - this.pos.y) * ky;
    }
    // keep above the road
    this.pos.y = Math.max(this.pos.y, car.surfY + 0.7);
    const la = M.bumper ? 30 : 3.5;
    this.look.set(car.x + hx * la * back, car.y + M.look - (car.ground ? 0 : 0.4), car.z + hz * la * back);
    // shake
    const amp = (set.shake ?? 0.7) * (0.012 * sp * sp + nitro * 0.03 + this.kick * 0.18 + (car.scrape ? 0.03 : 0));
    this.kick = Math.max(0, this.kick - dt * 2.5);
    const n1 = (noise2(this.time * 14, 1.3) - 0.5) * 2, n2 = (noise2(this.time * 15, 7.7) - 0.5) * 2;
    cam.position.copy(this.pos);
    cam.position.x += n1 * amp; cam.position.y += n2 * amp;
    cam.lookAt(this.look);
    if (car.stunt?.kind === 'roll' && set.rollCam !== false) { /* keep horizon level for comfort */ }
    // field of view grows with speed and nitro
    const fovT = (set.fov || 72) + sp * 9 + nitro * 7 + (car.nLevel === 3 && car.nT < 0.4 ? 8 * (1 - car.nT / 0.4) : 0);
    this.fov = damp(this.fov, fovT, 4, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  // returns true while a shot owns the camera
  updateShot(dt, car) {
    const s = this.shot, cam = this.cam;
    s.t += dt;
    if (s.t > s.dur) { this.shot = null; this.snap = true; return false; }
    const k = s.t / s.dur;
    if (s.kind === 'start') {
      // sweep from in front of the car around to behind it
      const a = car.va + Math.PI * (1 - k) * 0.95 + 0.25 * (1 - k);
      const r = lerp(9, 6.4, k), h = lerp(1.2, 1.95, k);
      cam.position.set(car.x + Math.sin(a) * r, car.y + h, car.z + Math.cos(a) * r);
      cam.lookAt(car.x, car.y + 0.9, car.z);
      this.heading = car.va;
    } else if (s.kind === 'kd' || s.kind === 'wreck') {
      const t = s.target;
      if (!s.p0) { const side = Math.random() < 0.5 ? 1 : -1; s.p0 = new THREE.Vector3(t.x + Math.cos(t.va) * 7 * side - Math.sin(t.va) * 3, t.y + 1.6, t.z - Math.sin(t.va) * 7 * side - Math.cos(t.va) * 3); }
      cam.position.lerp(s.p0, 0.2);
      cam.position.copy(s.p0);
      s.p0.x += Math.sin(t.va) * t.speed * dt * 0.7; s.p0.z += Math.cos(t.va) * t.speed * dt * 0.7;
      cam.lookAt(t.x, t.y + 0.6, t.z);
    } else if (s.kind === 'finish' || s.kind === 'orbit') {
      const a = (s.a0 ?? (s.a0 = car.va + 0.6)) + s.t * 0.35;
      cam.position.set(car.x + Math.sin(a) * 7.5, car.y + 2.2, car.z + Math.cos(a) * 7.5);
      cam.lookAt(car.x, car.y + 0.8, car.z);
    }
    if (Math.abs(cam.fov - (this.set.fov || 72)) > 0.01) { cam.fov = this.set.fov || 72; cam.updateProjectionMatrix(); }
    return true;
  }
}
