// Controls: multi-touch zones (left half, right half, the launcher over the plunger),
// mouse clicks on the same zones, the keyboard and controllers. Every finger is tracked by
// its pointer id, so lifting one finger never releases the other flipper, and a cancelled
// or lost pointer always lets its flipper drop.
import { readPad } from '../../shared/gamepad.js';

const KEYS = {
  L: ['ArrowLeft', 'KeyA', 'ShiftLeft'],
  R: ['ArrowRight', 'KeyD', 'ShiftRight'],
  plunge: ['Space', 'ArrowDown', 'Enter', 'KeyS'],
};

export class Input {
  // surface: element that receives the touches; o: { isActive(), launchRect(), canLaunch(),
  //   onAction(name), onFirst() }
  constructor(surface, o) {
    this.el = surface; this.o = o;
    this.ptr = new Map(); // pointerId -> { zone, y0, t0 }
    this.keys = new Set();
    this.L = false; this.R = false; this.plunge = null;
    this.keyPlungeT = 0; this.padPrev = []; this.lastDevice = matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb';
    this.ac = new AbortController();
    const on = (t, ev, f, opt = {}) => t.addEventListener(ev, f, { ...opt, signal: this.ac.signal });
    on(surface, 'pointerdown', (e) => this.down(e));
    on(surface, 'pointermove', (e) => this.move(e));
    on(surface, 'pointerup', (e) => this.up(e));
    on(surface, 'pointercancel', (e) => this.up(e));
    on(surface, 'lostpointercapture', (e) => this.up(e));
    on(surface, 'contextmenu', (e) => e.preventDefault());
    // iOS: no double-tap zoom or magnifier inside the playing area
    on(surface, 'touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    on(surface, 'dblclick', (e) => e.preventDefault());
    on(window, 'keydown', (e) => this.key(e, true));
    on(window, 'keyup', (e) => this.key(e, false));
    on(window, 'blur', () => this.releaseAll());
    on(document, 'visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  zoneAt(x, y) {
    const r = this.el.getBoundingClientRect();
    const lx = x - r.left, ly = y - r.top;
    if (this.o.canLaunch()) {
      const L = this.o.launchRect();
      if (L && lx >= L.x && lx <= L.x + L.w && ly >= L.y && ly <= L.y + L.h) return 'plunge';
    }
    if (lx < 0 || ly < 0 || lx > r.width || ly > r.height) return null;
    return lx < r.width / 2 ? 'L' : 'R';
  }

  down(e) {
    if (e.button > 0 && e.pointerType === 'mouse') return;
    this.o.onFirst?.();
    this.lastDevice = e.pointerType === 'mouse' ? 'kb' : 'touch';
    const zone = this.zoneAt(e.clientX, e.clientY);
    if (!zone) return;
    e.preventDefault();
    try { this.el.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    this.ptr.set(e.pointerId, { zone, y0: e.clientY, t0: performance.now(), pull: 0 });
    this.sync();
  }
  move(e) {
    const p = this.ptr.get(e.pointerId);
    if (!p) return;
    if (p.zone === 'plunge') {
      // drag down sets the pull directly (about 140 px for full power)
      p.pull = Math.max(0, Math.min(1, (e.clientY - p.y0) / 140));
      return;
    }
    // a finger that slides over the middle switches flippers; leaving the area releases
    const z = this.zoneAt(e.clientX, e.clientY);
    const nz = z === 'plunge' ? p.zone : z;
    if (nz !== p.zone) { p.zone = nz; this.sync(); }
  }
  up(e) {
    if (!this.ptr.has(e.pointerId)) return;
    this.ptr.delete(e.pointerId);
    try { this.el.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    this.sync();
  }
  releaseAll() {
    this.ptr.clear(); this.keys.clear();
    this.sync();
  }

  key(e, isDown) {
    const code = e.code;
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
    if (!isDown) { if (this.keys.delete(code)) this.sync(); return; }
    if (!this.o.isActive()) return;
    const mine = [...KEYS.L, ...KEYS.R, ...KEYS.plunge, 'Escape', 'KeyP', 'KeyR', 'KeyM', 'KeyQ', 'KeyW', 'KeyE', 'ArrowUp'];
    if (!mine.includes(code)) return;
    // menus handle Enter and Space on focused buttons themselves
    if ((code === 'Enter' || code === 'Space') && this.o.menuOpen?.() && t instanceof HTMLButtonElement) return;
    e.preventDefault();
    this.lastDevice = 'kb';
    this.o.onFirst?.();
    if (e.repeat) return;
    if (code === 'Escape' || code === 'KeyP') return this.o.onAction('pause');
    if (code === 'KeyR') return this.o.onAction('restart');
    if (code === 'KeyM') return this.o.onAction('mute');
    if (code === 'KeyQ') return this.o.onAction('nudgeL');
    if (code === 'KeyE') return this.o.onAction('nudgeR');
    if (code === 'KeyW' || code === 'ArrowUp') return this.o.onAction('nudgeU');
    this.keys.add(code);
    if (KEYS.plunge.includes(code)) this.keyPlungeT = performance.now();
    this.sync();
  }

  sync() {
    let L = false, R = false, plunge = null;
    for (const p of this.ptr.values()) {
      if (p.zone === 'L') L = true;
      else if (p.zone === 'R') R = true;
      else if (p.zone === 'plunge') plunge = p;
    }
    for (const k of this.keys) { if (KEYS.L.includes(k)) L = true; if (KEYS.R.includes(k)) R = true; }
    this.touchL = L; this.touchR = R; this.touchPlunge = plunge;
    this.compose();
  }

  compose() {
    const pad = this.pad || {};
    const L = this.touchL || pad.L, R = this.touchR || pad.R;
    if (L !== this.L) { this.L = L; this.o.onFlipper('L', L); }
    if (R !== this.R) { this.R = R; this.o.onFlipper('R', R); }
  }

  // once per frame: controllers and the charging plunger
  update() {
    const p = readPad();
    const pad = { L: false, R: false, plunge: false };
    if (p) {
      if (p.active) { this.lastDevice = 'pad'; this.o.onFirst?.(); }
      const b = p.b, prev = this.padPrev;
      if (this.o.isActive()) {
        pad.L = b[4] > 0.5 || b[6] > 0.3;
        pad.R = b[5] > 0.5 || b[7] > 0.3;
        pad.plunge = b[0] > 0.5 || p.a[3] > 0.5;
        const edge = (i) => b[i] > 0.5 && !(prev[i] > 0.5);
        if (edge(9)) this.o.onAction('pause');
        if (edge(3) || edge(12)) this.o.onAction('nudgeU');
        if (edge(14)) this.o.onAction('nudgeL');
        if (edge(15)) this.o.onAction('nudgeR');
        if (edge(1) && this.o.menuOpen?.()) this.o.onAction('back');
        if (this.o.menuOpen?.()) {
          if (edge(12)) this.o.onAction('navUp'); if (edge(13)) this.o.onAction('navDown');
          if (edge(14)) this.o.onAction('navLeft'); if (edge(15)) this.o.onAction('navRight');
          if (edge(0)) this.o.onAction('navOk');
        }
      }
      this.padPrev = b.slice();
    }
    if (this.o.menuOpen?.()) { pad.L = false; pad.R = false; pad.plunge = false; }
    this.pad = pad;
    this.compose();
    // plunger: touch pull or hold time, keys and controller by hold time
    let want = null;
    const now = performance.now();
    if (this.touchPlunge) {
      const held = Math.min(1, (now - this.touchPlunge.t0) / 1100);
      want = Math.max(held, this.touchPlunge.pull);
    } else if ([...this.keys].some((k) => KEYS.plunge.includes(k))) {
      want = Math.min(1, (now - this.keyPlungeT) / 1100);
    } else if (pad.plunge) {
      if (!this.padPlungeT) this.padPlungeT = now;
      want = Math.min(1, (now - this.padPlungeT) / 1100);
    }
    if (!pad.plunge) this.padPlungeT = 0;
    this.plunge = want;
    return want;
  }

  dispose() { this.ac.abort(); this.ptr.clear(); this.keys.clear(); }
}
