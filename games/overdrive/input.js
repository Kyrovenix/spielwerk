// Keyboard, several controllers at once (PS5 DualSense and others) and touch. Every local
// player is bound to one device; menus listen to all of them.
import { isPlayStation } from '../../shared/gamepad.js';

const btnValue = (b) => (b == null ? 0 : typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0));
function hat(v) {
  if (!(v >= -1.05 && v <= 1.05)) return [0, 0, 0, 0];
  const i = Math.round((v + 1) * 3.5) % 8;
  return [i === 7 || i <= 1 ? 1 : 0, i >= 3 && i <= 5 ? 1 : 0, i >= 5 && i <= 7 ? 1 : 0, i >= 1 && i <= 3 ? 1 : 0];
}
// buttons 0 ✕ 1 ○ 2 □ 3 △ 4 L1 5 R1 6 L2 7 R2 8 Create 9 Options 10 L3 11 R3 12-15 d-pad 16 PS
function toStandard(p) {
  const raw = p.buttons.map(btnValue), a = p.axes;
  if (p.mapping === 'standard' || !isPlayStation(p)) { const b = raw.slice(); while (b.length < 17) b.push(0); return { b, a: [a[0] || 0, a[1] || 0, a[2] || 0, a[3] || 0] }; }
  const b = new Array(17).fill(0);
  b[0] = raw[1] || 0; b[1] = raw[2] || 0; b[2] = raw[0] || 0; b[3] = raw[3] || 0;
  for (let i = 4; i <= 11; i++) b[i] = raw[i] || 0;
  b[16] = raw[12] || 0;
  if (a.length > 9) { const d = hat(a[9]); b[12] = d[0]; b[13] = d[1]; b[14] = d[2]; b[15] = d[3]; } else for (let i = 12; i <= 15; i++) b[i] = raw[i + 1] || 0;
  // triggers on axes 3/4 for raw PlayStation layouts
  if (a.length >= 6) { b[6] = Math.max(b[6], ((a[3] ?? -1) + 1) / 2); b[7] = Math.max(b[7], ((a[4] ?? -1) + 1) / 2); }
  return { b, a: [a[0] || 0, a[1] || 0, a[2] || 0, (a.length >= 6 ? a[5] : a[3]) || 0] };
}

const KB = {
  kb: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS', 'ShiftLeft', 'ShiftRight'], nitro: ['Space', 'KeyN'], cam: ['KeyC'], back: ['KeyQ'], respawn: ['KeyR'] },
  kbL: { left: ['KeyA'], right: ['KeyD'], gas: ['KeyW'], brake: ['KeyS', 'ShiftLeft'], nitro: ['Space', 'KeyF'], cam: ['KeyC'], back: ['KeyQ'], respawn: ['KeyR'] },
  kbR: { left: ['ArrowLeft'], right: ['ArrowRight'], gas: ['ArrowUp'], brake: ['ArrowDown', 'ShiftRight'], nitro: ['Enter', 'NumpadEnter', 'Numpad0', 'ControlRight'], cam: ['Period', 'Numpad1'], back: ['Comma', 'Numpad2'], respawn: ['Backspace', 'Numpad3'] },
};
export const DEVICE_NAMES = { kb: 'Tastatur', kbL: 'Tastatur links (WASD)', kbR: 'Tastatur rechts (Pfeile)', touch: 'Touch' };

export class Input {
  constructor(signal, isActive = () => true) {
    this.keys = new Set(); this.prevKeys = new Set(); this.down = new Set();
    this.pads = new Map(); // index -> {p, b, a, pb, kind, t}
    this.last = 'kb'; this.lastPad = -1;
    this.isActive = isActive;
    this.touch = { left: 0, right: 0, nitro: 0, drift: 0, gas: 0, steer: 0, pause: 0, nitroPrev: 0, driftPrev: 0 };
    this.menuRepeat = { dir: null, t: 0 };
    this.onDevice = null;
    const opt = { signal };
    window.addEventListener('keydown', (e) => {
      if (!this.isActive()) return;
      this.keys.add(e.code); this.down.add(e.code);
      if (this.last !== 'kb') { this.last = 'kb'; this.onDevice?.('kb'); }
    }, opt);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), opt);
    window.addEventListener('blur', () => this.keys.clear(), opt);
  }

  // call once per frame before reading
  poll() {
    let list = [];
    try { list = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { list = []; }
    const seen = new Set();
    for (const p of list) {
      if (!p || !p.connected || !p.buttons) continue;
      seen.add(p.index);
      let s = this.pads.get(p.index);
      if (!s || s.id !== p.id) { s = { id: p.id, p, b: new Array(17).fill(0), a: [0, 0, 0, 0], pb: new Array(17).fill(0), kind: isPlayStation(p) ? 'ps' : 'xbox', rest: p.axes.slice() }; this.pads.set(p.index, s); }
      s.p = p; s.pb = s.b;
      const st = toStandard(p); s.b = st.b; s.a = st.a;
      let act = false;
      for (let i = 0; i < 17; i++) if (s.b[i] > 0.5 && !(s.pb[i] > 0.5)) act = true;
      if (Math.abs(s.a[0]) > 0.5 || Math.abs(s.a[1]) > 0.5) act = true;
      if (act && (this.last !== 'pad' || this.lastPad !== p.index)) { this.last = 'pad'; this.lastPad = p.index; this.onDevice?.('pad'); }
    }
    for (const k of [...this.pads.keys()]) if (!seen.has(k)) this.pads.delete(k);
  }
  endFrame() { this.down.clear(); this.touch.nitroPrev = this.touch.nitro; this.touch.driftPrev = this.touch.drift; }

  padList() { return [...this.pads.entries()].map(([i, s]) => ({ dev: 'pad:' + i, index: i, kind: s.kind, id: s.id })); }
  kind(dev) { if (dev?.startsWith('pad:')) return this.pads.get(+dev.slice(4))?.kind || 'xbox'; return dev === 'touch' ? 'touch' : 'kb'; }
  hintKind() { return this.last === 'pad' ? (this.pads.get(this.lastPad)?.kind || 'ps') : this.last; }

  any(codes) { for (const c of codes) if (this.keys.has(c)) return true; return false; }
  tapped(codes) { for (const c of codes) if (this.down.has(c)) return true; return false; }
  btn(s, i) { return s.b[i] > 0.5; }
  btnTap(s, i) { return s.b[i] > 0.5 && !(s.pb[i] > 0.5); }

  // driving input of one player
  drive(dev, o = {}) {
    const r = { steer: 0, throttle: 1, brake: false, drift: false, nitroTap: false, camTap: false, back: false, respawnTap: false, pauseTap: false, gasHeld: false };
    if (dev === 'kb' || dev === 'kbL' || dev === 'kbR') {
      const K = KB[dev];
      r.steer = (this.any(K.right) ? 1 : 0) - (this.any(K.left) ? 1 : 0);
      r.gasHeld = this.any(K.gas); r.throttle = r.gasHeld ? 1 : 0;
      r.brake = this.any(K.brake);
      r.nitroTap = this.tapped(K.nitro);
      r.camTap = this.tapped(K.cam);
      r.back = this.any(K.back);
      r.respawnTap = this.tapped(K.respawn);
      r.pauseTap = dev !== 'kbR' && (this.tapped(['Escape', 'KeyP']));
    } else if (dev?.startsWith('pad:')) {
      const s = this.pads.get(+dev.slice(4));
      if (s) {
        let x = s.a[0]; const dz = 0.12;
        x = Math.abs(x) < dz ? 0 : Math.sign(x) * ((Math.abs(x) - dz) / (1 - dz)) ** 1.35;
        if (this.btn(s, 14)) x = -1; if (this.btn(s, 15)) x = 1;
        r.steer = x;
        r.throttle = s.b[7]; r.gasHeld = s.b[7] > 0.15;
        r.brake = s.b[6] > 0.35 || this.btn(s, 2);
        r.nitroTap = this.btnTap(s, 0) || this.btnTap(s, 5);
        r.camTap = this.btnTap(s, 3);
        r.back = this.btn(s, 4);
        r.respawnTap = this.btnTap(s, 8);
        r.pauseTap = this.btnTap(s, 9);
      }
    } else if (dev === 'touch') {
      const t = this.touch;
      r.steer = t.steer || (t.right - t.left);
      r.gasHeld = !!t.gas; r.throttle = t.gas ? 1 : 0;
      r.brake = !!t.drift;
      r.nitroTap = t.nitro && !t.nitroPrev;
      r.pauseTap = !!t.pause; t.pause = 0;
    }
    if (o.autoAccel) r.throttle = Math.max(r.throttle, 1);
    return r;
  }

  // menus: edges from every device, with auto repeat on held directions
  menu(dt) {
    const m = { up: false, down: false, left: false, right: false, ok: false, back: false, tabL: false, tabR: false, x: false, y: false, start: false, padUsed: false };
    if (this.tapped(['ArrowUp'])) m.up = true;
    if (this.tapped(['ArrowDown'])) m.down = true;
    if (this.tapped(['ArrowLeft'])) m.left = true;
    if (this.tapped(['ArrowRight'])) m.right = true;
    if (this.tapped(['Enter', 'NumpadEnter'])) m.ok = true;
    if (this.tapped(['Escape', 'Backspace'])) m.back = true;
    if (this.tapped(['KeyQ', 'PageUp'])) m.tabL = true;
    if (this.tapped(['KeyE', 'PageDown'])) m.tabR = true;
    let dir = null;
    for (const s of this.pads.values()) {
      if (this.btnTap(s, 0)) m.ok = true;
      if (this.btnTap(s, 1)) m.back = true;
      if (this.btnTap(s, 4)) m.tabL = true;
      if (this.btnTap(s, 5)) m.tabR = true;
      if (this.btnTap(s, 2)) m.x = true;
      if (this.btnTap(s, 3)) m.y = true;
      if (this.btnTap(s, 9)) m.start = true;
      const ax = s.a[0], ay = s.a[1];
      if (this.btn(s, 12) || ay < -0.6) dir = 'up';
      else if (this.btn(s, 13) || ay > 0.6) dir = 'down';
      else if (this.btn(s, 14) || ax < -0.6) dir = 'left';
      else if (this.btn(s, 15) || ax > 0.6) dir = 'right';
      if (m.ok || m.back || dir) m.padUsed = true;
    }
    const R = this.menuRepeat;
    if (dir) {
      if (R.dir !== dir) { R.dir = dir; R.t = 0.38; m[dir] = true; }
      else { R.t -= dt; if (R.t <= 0) { R.t = 0.11; m[dir] = true; } }
    } else R.dir = null;
    return m;
  }

  rumble(dev, strong, weak, ms) {
    if (!dev?.startsWith('pad:')) return;
    const s = this.pads.get(+dev.slice(4));
    const a = s?.p?.vibrationActuator;
    if (!a) return;
    try { a.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }); } catch { /* unsupported */ }
  }
  // which device pressed "join" this frame (for the splitscreen lobby)
  joinPressed() {
    const out = [];
    if (this.tapped(['Space', 'KeyF'])) out.push('kbL');
    if (this.tapped(['Enter', 'NumpadEnter'])) out.push('kbR');
    for (const [i, s] of this.pads) if (this.btnTap(s, 0)) out.push('pad:' + i);
    return out;
  }
}

// button glyphs for hints
export const GLYPH = {
  ps: { ok: '✕', back: '○', x: '□', y: '△', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', start: 'Options', select: 'Create', nitro: '✕', drift: 'L2', cam: '△' },
  xbox: { ok: 'A', back: 'B', x: 'X', y: 'Y', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', start: 'Menü', select: 'Ansicht', nitro: 'A', drift: 'LT', cam: 'Y' },
  kb: { ok: 'Enter', back: 'Esc', x: 'X', y: 'Y', l1: 'Q', r1: 'E', l2: '', r2: '', start: 'Esc', select: 'R', nitro: 'Leertaste', drift: 'S', cam: 'C' },
  touch: { ok: 'Tippen', back: 'Zurück', x: '', y: '', l1: '', r1: '', start: 'Pause', select: '', nitro: 'NITRO', drift: 'DRIFT', cam: '' },
};
