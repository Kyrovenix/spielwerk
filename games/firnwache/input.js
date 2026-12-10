// Mouse and keyboard (with pointer lock), gamepad and touch, merged into one input state.
import { readPad, currentPad, rumble as padRumble } from '../../shared/gamepad.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class FpsInput {
  constructor(el, signal, isActive) {
    this.el = el;
    this.isActive = isActive;
    this.keys = new Set();
    this.mouse = { l: false, r: false };
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.edges = new Set();
    this.padPrev = [];
    this.last = 'kb';
    this.touch = { mx: 0, my: 0, fire: false, ads: false, lookDX: 0, lookDY: 0 };
    this.locked = false;
    const on = (t, f, o = {}) => window.addEventListener(t, f, { ...o, signal });
    on('keydown', (e) => {
      if (!this.isActive()) return;
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && this.locked) e.preventDefault();
      if (!e.repeat) this.edges.add(e.code);
      this.keys.add(e.code);
      this.last = 'kb';
    });
    on('keyup', (e) => this.keys.delete(e.code));
    on('blur', () => { this.keys.clear(); this.mouse.l = this.mouse.r = false; });
    on('mousemove', (e) => {
      if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; }
      else if (this.free && this.isActive()) {
        // fallback without pointer lock: movement while the cursor is over the game
        this.dx += e.movementX; this.dy += e.movementY;
        const r = el.getBoundingClientRect();
        this.edgeX = e.clientX < r.left + r.width * 0.08 ? -1 : e.clientX > r.right - r.width * 0.08 ? 1 : 0;
      }
    });
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouse.l = true;
      if (e.button === 2) this.mouse.r = true;
      this.last = 'kb';
    }, { signal });
    on('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    el.addEventListener('wheel', (e) => { if (this.locked || this.free) { e.preventDefault(); this.wheel += Math.sign(e.deltaY); } }, { passive: false, signal });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.onLock?.(this.locked); }, { signal });
    document.addEventListener('pointerlockerror', () => { this.locked = false; this.onLockError?.(); }, { signal });
  }

  lock() {
    try {
      const p = this.el.requestPointerLock?.({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => {
        // some browsers refuse unadjusted movement: try once more without it
        try {
          const q = this.el.requestPointerLock();
          if (q && q.catch) q.catch(() => this.onLockError?.());
        } catch { this.onLockError?.(); }
      });
      else if (!this.el.requestPointerLock) this.onLockError?.();
    } catch { this.onLockError?.(); }
  }

  unlock() { if (document.pointerLockElement === this.el) document.exitPointerLock(); }

  // the controller in use (see shared/gamepad.js: the first listed device is often another one)
  pad() { return currentPad(); }

  // Reads everything for this frame. dt for gamepad look speed.
  read(dt, sens, invert) {
    const k = this.keys, out = {
      mx: 0, my: 0, lookX: 0, lookY: 0, fire: false, ads: false, jump: false, crouch: false, sprint: false,
      reload: false, weapon: -1, cycle: 0, grenade: false, pause: false, padPause: false, next: false, padAim: false,
      melee: false, light: false, use: false,
    };
    out.mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    out.my = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    out.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    // crouch on C only: Ctrl+W would close the browser tab
    out.crouch = k.has('KeyC');
    out.fire = this.mouse.l;
    out.ads = this.mouse.r;
    const e = this.edges;
    out.jump = e.has('Space');
    out.reload = e.has('KeyR');
    out.grenade = e.has('KeyG') || e.has('KeyF');
    out.next = e.has('Enter') || e.has('KeyN');
    out.pause = e.has('Escape') || e.has('KeyP');
    out.melee = e.has('KeyV');
    out.use = e.has('KeyE');
    out.light = e.has('KeyT');
    if (e.has('Digit1')) out.weapon = 0;
    if (e.has('Digit2')) out.weapon = 1;
    if (e.has('Digit3')) out.weapon = 2;
    if (e.has('Digit4')) out.weapon = 3;
    if (e.has('KeyQ')) out.cycle = -2; // last weapon
    out.cycle = out.cycle || clamp(this.wheel, -1, 1);
    this.wheel = 0;
    const m = 0.0022 * sens;
    out.lookX = this.dx * m;
    out.lookY = this.dy * m * (invert ? -1 : 1);
    this.dx = this.dy = 0;
    if (!this.locked && this.free && this.edgeX) out.lookX += this.edgeX * 1.6 * sens * dt;
    e.clear();

    // gamepad: twin stick, read in the standard layout
    const P = readPad();
    if (P) {
      const b = (i) => P.b[i] || 0;
      const now = P.b.map((v) => v > 0.5);
      const down = (i) => now[i] && !this.padPrev[i];
      const dz = (v, d = 0.14) => (Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d));
      const lx = dz(P.a[0]), ly = dz(P.a[1]), rx = dz(P.a[2], 0.12), ry = dz(P.a[3], 0.12);
      if (P.active) this.last = 'pad';
      this.padKind = P.kind;
      if (this.last === 'pad') {
        if (Math.abs(lx) + Math.abs(ly) > 0.02) { out.mx = lx; out.my = -ly; }
        // response curve plus a ramp when the stick is held at the edge
        const mag = Math.hypot(rx, ry);
        this.turnBoost = mag > 0.95 ? Math.min(1, (this.turnBoost || 0) + dt * 2.2) : 0;
        const speed = (2.6 + this.turnBoost * 1.8) * sens;
        const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
        out.lookX += curve(rx) * speed * dt;
        out.lookY += curve(ry) * speed * 0.75 * dt * (invert ? -1 : 1);
        out.fire = out.fire || b(7) > 0.35;
        out.ads = out.ads || b(6) > 0.35;
        out.padAim = true;
        out.sprint = out.sprint || now[10];
        out.crouch = out.crouch || now[1];
        if (down(0)) out.jump = true;
        if (down(2)) { out.reload = true; out.use = true; } // in an upgrade ring □ / X takes it
        if (down(3) || down(12)) out.cycle = down(12) ? -1 : 1;
        if (down(11)) out.melee = true;
        if (down(13)) out.light = true;
        if (down(5)) out.grenade = true;
        if (down(9)) { out.pause = true; out.padPause = true; }
        if (down(8)) out.next = true;
        if (down(14)) out.weapon = 0;
        if (down(15)) out.weapon = 2;
      }
      this.padPrev = now;
    } else this.padPrev = [];

    // touch
    const t = this.touch;
    if (t.active) {
      out.mx = out.mx || t.mx; out.my = out.my || t.my;
      // stick pushed all the way forward: sprint
      if (t.my > 0.92) out.sprint = true;
      out.lookX += t.lookDX * 0.0042 * sens; out.lookY += t.lookDY * 0.0042 * sens * (invert ? -1 : 1);
      t.lookDX = t.lookDY = 0;
      out.fire = out.fire || t.fire;
      out.ads = out.ads || t.ads;
      if (t.jump) { out.jump = true; t.jump = false; }
      if (t.reload) { out.reload = true; t.reload = false; }
      if (t.cycle) { out.cycle = 1; t.cycle = false; }
      if (t.grenade) { out.grenade = true; t.grenade = false; }
      if (t.melee) { out.melee = true; t.melee = false; }
      if (t.use) { out.use = true; t.use = false; }
      if (t.next) { out.next = true; t.next = false; }
      out.crouch = out.crouch || t.crouch;
    }
    // normalise the move vector
    const l = Math.hypot(out.mx, out.my);
    if (l > 1) { out.mx /= l; out.my /= l; }
    return out;
  }

  rumble(strong, weak, ms) {
    if (this.last === 'pad') padRumble(strong, weak, ms);
  }
}
