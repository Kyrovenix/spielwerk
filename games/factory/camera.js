// Strategy camera: looks at a point on the ground from a distance, turns, tilts and zooms
// smoothly. Keyboard panning and the mouse wheel are handled here; dragging is passed in by
// the controls (left or middle button pans, right button turns, two fingers pinch and turn).
import * as THREE from 'three';
import { MAP } from './data.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LIMIT = MAP / 2 + 6;

export class RtsCamera {
  constructor(camera, dom) {
    this.cam = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(0, 0, 4);
    this.yaw = 0.55; this.pitch = 0.88; this.dist = 34;
    this.want = { x: 0, z: 4, yaw: 0.55, pitch: 0.88, dist: 34 };
    this.keys = new Set();
    this.speed = 1;
    this.minDist = 6; this.maxDist = 140;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._v = new THREE.Vector3(); this._n = new THREE.Vector2();
    this.orbit = false;
  }

  // ground point under a client position, or null
  ground(cx, cy, out = new THREE.Vector3()) {
    const r = this.dom.getBoundingClientRect();
    this._n.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this._n, this.cam);
    return this.ray.ray.intersectPlane(this.plane, out);
  }

  // pan by a screen distance in pixels
  panPixels(dx, dy) {
    const r = this.dom.getBoundingClientRect();
    const k = (this.dist * 1.25) / Math.max(200, r.height);
    const c = Math.cos(this.want.yaw), s = Math.sin(this.want.yaw);
    this.want.x -= (dx * c + dy * s / Math.max(0.35, Math.sin(this.pitch))) * k * 0.9;
    this.want.z -= (-dx * s + dy * c / Math.max(0.35, Math.sin(this.pitch))) * k * 0.9;
    this.clampWant();
  }
  rotatePixels(dx, dy) {
    this.want.yaw -= dx * 0.006;
    this.want.pitch = clamp(this.want.pitch + dy * 0.004, 0.32, 1.45);
  }
  // zoom by factor, keeping the point under (cx, cy) in place
  zoom(f, cx, cy) {
    const nd = clamp(this.want.dist * f, this.minDist, this.maxDist);
    const real = nd / this.want.dist;
    if (cx != null) {
      const p = this.ground(cx, cy, this._v);
      if (p) { this.want.x += (p.x - this.want.x) * (1 - real); this.want.z += (p.z - this.want.z) * (1 - real); }
    }
    this.want.dist = nd;
    this.clampWant();
  }
  clampWant() {
    this.want.x = clamp(this.want.x, -LIMIT, LIMIT);
    this.want.z = clamp(this.want.z, -LIMIT, LIMIT);
  }
  focus(x, z, dist) {
    this.want.x = x; this.want.z = z;
    if (dist) this.want.dist = clamp(dist, this.minDist, this.maxDist);
    this.clampWant();
  }
  snap() {
    this.target.set(this.want.x, 0, this.want.z);
    this.yaw = this.want.yaw; this.pitch = this.want.pitch; this.dist = this.want.dist;
  }

  update(dt) {
    const k = this.keys;
    if (this.orbit) this.want.yaw += dt * 0.06;
    let mx = 0, mz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (mx || mz) {
      const sp = this.want.dist * 1.1 * dt * this.speed * (k.has('ShiftLeft') || k.has('ShiftRight') ? 2.2 : 1);
      const c = Math.cos(this.want.yaw), s = Math.sin(this.want.yaw);
      this.want.x += (mx * c + mz * s) * sp;
      this.want.z += (-mx * s + mz * c) * sp;
      this.clampWant();
    }
    if (k.has('KeyQ')) this.want.yaw += dt * 1.6;
    if (k.has('KeyE')) this.want.yaw -= dt * 1.6;
    if (k.has('Equal') || k.has('NumpadAdd')) this.zoom(1 - dt * 1.6);
    if (k.has('Minus') || k.has('NumpadSubtract')) this.zoom(1 + dt * 1.6);
    const f = 1 - Math.exp(-dt * 12);
    this.target.x += (this.want.x - this.target.x) * f;
    this.target.z += (this.want.z - this.target.z) * f;
    this.yaw += (this.want.yaw - this.yaw) * f;
    this.pitch += (this.want.pitch - this.pitch) * f;
    this.dist += (this.want.dist - this.dist) * f;
    // the camera tilts a little flatter when zoomed in
    const pitch = this.pitch - (1 - clamp((this.dist - 6) / 40, 0, 1)) * 0.12;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    this.cam.position.set(this.target.x + Math.sin(this.yaw) * cp * this.dist, sp * this.dist, this.target.z + Math.cos(this.yaw) * cp * this.dist);
    this.cam.lookAt(this.target.x, 0, this.target.z);
  }
}
