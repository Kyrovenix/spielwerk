// Camera of the simulation: orbits a target point. Modes: free (drag to turn, pinch or wheel to
// zoom, two fingers or the right mouse button to pan), follow a vehicle, overview of the whole
// bridge and an exact side view like the editor's.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

export class SimCamera {
  constructor(camera, dom) {
    this.cam = camera;
    this.dom = dom;
    this.mode = 'overview';
    this.target = new THREE.Vector3();
    this.yaw = 0.5; this.pitch = 0.3; this.dist = 40;
    this.want = { x: 0, y: 0, z: 0, yaw: 0.5, pitch: 0.3, dist: 40, fov: 50 };
    this.pointers = new Map();
    this.ac = new AbortController();
    this.follow = null;
    this.touched = false;
    const on = (t, e, f, o = {}) => t.addEventListener(e, f, { ...o, signal: this.ac.signal });
    on(dom, 'pointerdown', (e) => { dom.setPointerCapture?.(e.pointerId); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); this.touched = true; });
    on(dom, 'pointermove', (e) => this.move(e));
    const up = (e) => { this.pointers.delete(e.pointerId); this.pinch = null; };
    on(dom, 'pointerup', up); on(dom, 'pointercancel', up);
    on(dom, 'contextmenu', (e) => e.preventDefault());
    on(dom, 'wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    for (const ev of ['gesturestart', 'gesturechange']) on(dom, ev, (e) => e.preventDefault());
  }
  dispose() { this.ac.abort(); }

  setBounds(b) { this.bounds = b; } // { x0, x1, y0, y1 }

  setMode(m, follow) {
    this.mode = m;
    if (follow !== undefined) this.follow = follow;
    const b = this.bounds;
    const span = b.x1 - b.x0, h = Math.max(6, b.y1 - b.y0);
    if (m === 'overview') Object.assign(this.want, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: 0, yaw: 0.62, pitch: 0.42, dist: (Math.max(span, h * 1.6) * 0.85 + 12) * Math.max(1, 1.3 / Math.max(0.3, this.cam.aspect)), fov: 50 });
    if (m === 'side') {
      const fov = 26, vh = Math.max(h + 6, (span + 8) / Math.max(0.3, this.cam.aspect));
      Object.assign(this.want, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: 0, yaw: 0, pitch: 0.02, dist: vh / 2 / Math.tan((fov * Math.PI) / 360) + 6, fov });
    }
    if (m === 'follow') Object.assign(this.want, { yaw: 0.9, pitch: 0.2, dist: 16, fov: 55 });
    if (m === 'free') this.want.fov = 50;
  }

  // the camera exactly where the editor looked: centre (cx, cy) and visible height in metres
  matchEditor(cx, cy, visH) {
    const fov = 26;
    Object.assign(this.want, { x: cx, y: cy, z: 0, yaw: 0, pitch: 0, dist: visH / 2 / Math.tan((fov * Math.PI) / 360), fov });
    this.snap();
  }

  snap() {
    const w = this.want;
    this.target.set(w.x, w.y, w.z); this.yaw = w.yaw; this.pitch = w.pitch; this.dist = w.dist;
    this.cam.fov = w.fov; this.cam.updateProjectionMatrix();
    this.apply();
  }

  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.mode === 'side' || this.mode === 'overview') { if (Math.abs(dx) + Math.abs(dy) > 2) this.mode = this.mode === 'side' ? 'free' : 'free'; }
    if (this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (this.pinch) { this.zoom(this.pinch.d / Math.max(1, d)); this.pan(mx - this.pinch.mx, my - this.pinch.my); }
      this.pinch = { d, mx, my };
      return;
    }
    if (p.b === 2 || p.b === 1) { this.pan(dx, dy); return; }
    this.want.yaw -= dx * 0.006;
    this.want.pitch = clamp(this.want.pitch + dy * 0.004, -0.15, 1.35);
  }
  zoom(f) { this.want.dist = clamp(this.want.dist * f, 4, 400); }
  pan(dx, dy) {
    if (this.mode === 'follow') this.mode = 'free';
    const k = this.dist * 0.0018;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.want.x -= dx * k * c; this.want.z += dx * k * s;
    this.want.y += dy * k;
  }

  update(dt, followPos) {
    const w = this.want;
    if (this.mode === 'follow' && followPos) { w.x = followPos.x; w.y = followPos.y + 1.5; w.z = 0; }
    const f = 1 - Math.exp(-dt * (this.mode === 'follow' ? 5 : 3.2));
    this.target.x += (w.x - this.target.x) * f; this.target.y += (w.y - this.target.y) * f; this.target.z += (w.z - this.target.z) * f;
    this.yaw = lerpA(this.yaw, w.yaw, f); this.pitch += (w.pitch - this.pitch) * f; this.dist += (w.dist - this.dist) * f;
    if (Math.abs(this.cam.fov - w.fov) > 0.05) { this.cam.fov += (w.fov - this.cam.fov) * f; this.cam.updateProjectionMatrix(); }
    this.apply();
  }
  apply() {
    const cp = Math.cos(this.pitch);
    this.cam.position.set(this.target.x + Math.sin(this.yaw) * cp * this.dist, this.target.y + Math.sin(this.pitch) * this.dist, this.target.z + Math.cos(this.yaw) * cp * this.dist);
    this.cam.lookAt(this.target);
  }
}
