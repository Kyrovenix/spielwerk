// Keyboard and mouse, gamepad and touch, merged into one input state per frame.
// Mouse: pointer lock when the page allows it; otherwise the camera follows the mouse while the
// pointer is over the game and keeps turning at the left and right edge (no button to hold).
import { readPad, rumble as padRumble } from '../../shared/gamepad.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dz = (v, d) => (Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d));
const NAV_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

export class Input {
  constructor(el, signal, isActive) {
    this.el = el;
    this.isActive = isActive;
    this.keys = new Set();
    this.edges = new Set();
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.locked = false;
    this.free = false; // no pointer lock: mouse look while hovering
    this.hover = false;
    this.edgeX = 0; this.edgeY = 0;
    this.drag = false;
    this.last = 'kb';
    this.padKind = 'ps';
    this.padPrev = [];
    this.stickRep = { dir: null, t: 0 };
    this.turnBoost = 0;
    this.touch = { active: false, mx: 0, my: 0, lookDX: 0, lookDY: 0, jump: false, jumpEdge: false, dash: false, recenter: false };
    const on = (t, f, o = {}) => window.addEventListener(t, f, { ...o, signal });
    on('keydown', (e) => {
      if (!this.isActive()) return;
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && this.playing?.()) e.preventDefault();
      if (!e.repeat) this.edges.add(e.code);
      this.keys.add(e.code);
      this.last = 'kb';
    });
    on('keyup', (e) => this.keys.delete(e.code));
    on('blur', () => { this.keys.clear(); this.drag = false; this.edgeX = this.edgeY = 0; });
    // a single event can report a huge jump (first event over the game, lock starting): cap it
    const cap = (v) => (v > 150 ? 150 : v < -150 ? -150 : v);
    on('mousemove', (e) => {
      if (this.locked || this.drag) { this.dx += cap(e.movementX || 0); this.dy += cap(e.movementY || 0); this.lastX = null; return; }
      if (!this.free || !this.hover || !this.playing?.()) { this.lastX = null; return; }
      // without the lock: the way the pointer moved since the last event over the game
      if (this.lastX != null) { this.dx += cap(e.clientX - this.lastX); this.dy += cap(e.clientY - this.lastY); }
      this.lastX = e.clientX; this.lastY = e.clientY;
      const r = el.getBoundingClientRect();
      const kx = (e.clientX - r.left) / Math.max(1, r.width), ky = (e.clientY - r.top) / Math.max(1, r.height);
      this.edgeX = kx < 0.07 ? -1 : kx > 0.93 ? 1 : 0;
      this.edgeY = ky < 0.06 ? -1 : ky > 0.94 ? 1 : 0;
    });
    el.addEventListener('mouseenter', () => { this.hover = true; this.lastX = null; }, { signal });
    el.addEventListener('mouseleave', () => { this.hover = false; this.edgeX = this.edgeY = 0; this.lastX = null; }, { signal });
    el.addEventListener('mousedown', (e) => {
      this.last = 'kb';
      if (!this.locked && !this.free && (e.button === 0 || e.button === 2)) this.drag = true;
    }, { signal });
    on('mouseup', () => { this.drag = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false, signal });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.onLock?.(this.locked); }, { signal });
    document.addEventListener('pointerlockerror', () => { this.locked = false; this.lockFailed(); }, { signal });
  }

  // pointer lock refused (sandboxed frame, browser setting): switch to hover look for good
  lockFailed() {
    if (this.free) return;
    this.free = true;
    this.onLockFailed?.();
  }

  lock() {
    if (this.free) return;
    try {
      const p = this.el.requestPointerLock?.({ unadjustedMovement: true });
      if (p && p.catch) {
        p.catch(() => {
          // some browsers refuse raw mouse input: once more without it
          try {
            const q = this.el.requestPointerLock();
            if (q && q.catch) q.catch(() => this.lockFailed());
          } catch { this.lockFailed(); }
        });
      } else if (!this.el.requestPointerLock) this.lockFailed();
    } catch { this.lockFailed(); }
  }

  unlock() { if (document.pointerLockElement === this.el) document.exitPointerLock(); }

  // mx/my: stick or keys (my forward), look: radians, the rest: pressed this frame.
  // nav/ok/cancel are for menus (d-pad, left stick, arrow keys).
  read(dt, sens, invert) {
    const k = this.keys, e = this.edges;
    const out = { mx: 0, my: 0, lookX: 0, lookY: 0, jump: false, jumpHeld: false, dash: false, pause: false, back: false, zoom: 0, confirm: false, recenter: false, nav: null, ok: false, cancel: false, any: false };
    out.mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    out.my = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    out.jump = e.has('Space');
    out.jumpHeld = k.has('Space');
    out.dash = e.has('ShiftLeft') || e.has('ShiftRight') || e.has('KeyK');
    out.pause = e.has('Escape') || e.has('KeyP');
    out.back = e.has('KeyR');
    out.confirm = e.has('Enter');
    out.recenter = e.has('KeyC');
    for (const c of e) if (NAV_KEYS[c]) out.nav = NAV_KEYS[c];
    // keyboard camera for players without a mouse
    out.lookX += ((k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0)) * 2.4 * dt;
    out.lookY += ((k.has('KeyF') ? 1 : 0) - (k.has('KeyT') ? 1 : 0)) * 1.6 * dt;
    const m = 0.0024 * sens * (this.free && !this.locked ? 0.85 : 1);
    out.lookX += this.dx * m;
    out.lookY += this.dy * m * (invert ? -1 : 1);
    this.dx = this.dy = 0;
    if (this.free && !this.locked && this.hover) {
      out.lookX += this.edgeX * 2.0 * sens * dt;
      out.lookY += this.edgeY * 1.0 * sens * dt * (invert ? -1 : 1);
    }
    out.zoom = clamp(this.wheel, -3, 3);
    this.wheel = 0;
    out.any = k.size > 0 || e.size > 0;
    e.clear();

    // gamepad, in the standard layout whatever the browser reports
    const P = readPad();
    if (P) {
      const now = P.b.map((v) => v > 0.5);
      const down = (i) => now[i] && !this.padPrev[i];
      const lx = dz(P.a[0], 0.16), ly = dz(P.a[1], 0.16), rx = dz(P.a[2], 0.12), ry = dz(P.a[3], 0.12);
      if (P.active) this.last = 'pad';
      this.padKind = P.kind;
      if (this.last === 'pad') {
        // the stick wins when it is pushed further than the keys
        if (Math.hypot(lx, ly) > Math.hypot(out.mx, out.my)) { out.mx = lx; out.my = -ly; }
        const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.5);
        // full deflection turns faster after a moment, for quick 180° looks
        this.turnBoost = Math.abs(rx) > 0.95 ? Math.min(1, this.turnBoost + dt * 2) : 0;
        out.lookX += curve(rx) * (3.0 + this.turnBoost * 1.6) * sens * dt;
        out.lookY += curve(ry) * 2.1 * sens * dt * (invert ? -1 : 1);
        if (down(0)) { out.jump = true; out.ok = true; out.confirm = true; }
        out.jumpHeld = out.jumpHeld || now[0];
        if (down(2) || down(5) || down(7)) out.dash = true;
        if (down(1)) { out.dash = true; out.cancel = true; }
        if (down(9)) out.pause = true;
        if (down(3) || down(8)) out.back = true;
        if (down(4) || down(11)) out.recenter = true;
        if (now[12]) out.zoom -= dt * 6;
        if (now[13]) out.zoom += dt * 6;
        // menus: d-pad, or the left stick with key repeat
        const dpad = down(12) ? 'up' : down(13) ? 'down' : down(14) ? 'left' : down(15) ? 'right' : null;
        let dir = null;
        if (Math.max(Math.abs(P.a[0]), Math.abs(P.a[1])) > 0.6) dir = Math.abs(P.a[0]) > Math.abs(P.a[1]) ? (P.a[0] > 0 ? 'right' : 'left') : (P.a[1] > 0 ? 'down' : 'up');
        const r = this.stickRep;
        if (dir !== r.dir) { r.dir = dir; r.t = 0.38; if (dir) out.nav = dir; }
        else if (dir && (r.t -= dt) <= 0) { r.t = 0.12; out.nav = dir; }
        if (dpad) out.nav = dpad;
        out.any = out.any || now.some(Boolean) || Math.abs(lx) + Math.abs(ly) > 0.1;
      }
      this.padPrev = now;
    } else this.padPrev = [];

    const t = this.touch;
    if (t.active) {
      if (Math.hypot(t.mx, t.my) > Math.hypot(out.mx, out.my)) { out.mx = t.mx; out.my = t.my; }
      out.lookX += t.lookDX * 0.0052 * sens;
      out.lookY += t.lookDY * 0.0042 * sens * (invert ? -1 : 1);
      t.lookDX = t.lookDY = 0;
      if (t.jumpEdge) { out.jump = true; t.jumpEdge = false; }
      out.jumpHeld = out.jumpHeld || t.jump;
      if (t.dash) { out.dash = true; t.dash = false; }
      if (t.recenter) { out.recenter = true; t.recenter = false; }
      out.any = out.any || out.jump || Math.abs(t.mx) + Math.abs(t.my) > 0.1;
    }
    const l = Math.hypot(out.mx, out.my);
    if (l > 1) { out.mx /= l; out.my /= l; }
    return out;
  }

  rumble(strong, weak, ms) {
    if (this.last === 'pad') padRumble(strong, weak, ms);
  }
}
