// Keyboard, controllers and touch. Every device turns into the same three keys of the game
// (left, right, jump) as a bit mask, see core/constants IN_*.
//
// Devices (strings, stored in the setup of a match):
//   'kb'      the whole keyboard for one player (both key sets)
//   'kb1'     key set 1 (A, D, W by default), 'kb2' key set 2 (arrow keys)
//   'pad0' …  one controller each (by the browser's gamepad index)
//   'touch'   touch buttons for one player, 'touchL' / 'touchR' the halves of a tablet for two
import { IN_LEFT, IN_RIGHT, IN_UP } from '../core/constants.js';
import { isPlayStation, padLabel, navMove } from '../../../shared/gamepad.js';

export const DEFAULT_BINDINGS = {
  kb1: { left: ['KeyA'], right: ['KeyD'], jump: ['KeyW', 'Space'] },
  kb2: { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'] },
  pad: { left: [14], right: [15], jump: [0, 12] }, // buttons in the standard layout
};
export const RESERVED_KEYS = ['Escape', 'Enter', 'Tab', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight'];
const ACTIONS = ['left', 'right', 'jump'];

const KEY_NAMES = {
  ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts', ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', Space: 'Leertaste',
  ShiftLeft: 'Umschalt links', ShiftRight: 'Umschalt rechts', ControlLeft: 'Strg links', ControlRight: 'Strg rechts', AltLeft: 'Alt', AltRight: 'Alt Gr',
  Enter: 'Eingabe', Backspace: 'Rücktaste', CapsLock: 'Feststelltaste', Escape: 'Esc', Tab: 'Tab', Comma: ',', Period: '.', Minus: '-', Slash: '-', Semicolon: 'Ö', Quote: 'Ä', BracketLeft: 'Ü', IntlBackslash: '<',
  NumpadEnter: 'Ziffernblock Eingabe', Insert: 'Einfg', Delete: 'Entf', Home: 'Pos1', End: 'Ende', PageUp: 'Bild hoch', PageDown: 'Bild runter',
};
let layout = null;
try { navigator.keyboard?.getLayoutMap?.().then((m) => { layout = m; }).catch(() => {}); } catch { /* not offered */ }

export function keyName(code) {
  if (!code) return '–';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  const ch = layout?.get?.(code);
  if (ch && ch.trim()) return ch.toUpperCase();
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Ziffernblock ${code.slice(6)}`;
  return code;
}

const PAD_NAMES_XB = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Menü', 10: 'L-Stick', 11: 'R-Stick', 12: 'Steuerkreuz hoch', 13: 'Steuerkreuz runter', 14: 'Steuerkreuz links', 15: 'Steuerkreuz rechts' };
const PAD_NAMES_PS = { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Create', 9: 'Options', 10: 'L3', 11: 'R3', 12: 'Steuerkreuz hoch', 13: 'Steuerkreuz runter', 14: 'Steuerkreuz links', 15: 'Steuerkreuz rechts' };
export const padButtonName = (i, kind = 'xbox') => (kind === 'ps' ? PAD_NAMES_PS : PAD_NAMES_XB)[i] ?? `Taste ${i}`;

// Checks bindings from storage: known actions, codes as strings, no reserved keys, no key twice.
export function cleanBindings(b) {
  const out = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
  const src = b && typeof b === 'object' ? b : {};
  const ok = (k) => typeof k === 'string' && /^[A-Za-z0-9]{2,24}$/.test(k) && !RESERVED_KEYS.includes(k);
  // stored keys first; a key can belong to one action only
  const used = new Set();
  for (const set of ['kb1', 'kb2']) for (const a of ACTIONS) {
    const v = Array.isArray(src[set]?.[a]) ? src[set][a].filter(ok) : [];
    out[set][a] = v.filter((k, i) => !used.has(k) && v.indexOf(k) === i).slice(0, 2);
    out[set][a].forEach((k) => used.add(k));
  }
  // an action left without a key gets its default keys that are still free
  for (const set of ['kb1', 'kb2']) for (const a of ACTIONS) {
    if (out[set][a].length) continue;
    out[set][a] = DEFAULT_BINDINGS[set][a].filter((k) => !used.has(k));
    out[set][a].forEach((k) => used.add(k));
  }
  for (const a of ACTIONS) {
    const v = src.pad?.[a];
    if (Array.isArray(v)) { const ks = v.filter((k) => Number.isInteger(k) && k >= 0 && k < 17 && k !== 9).slice(0, 2); if (ks.length) out.pad[a] = ks; }
  }
  return out;
}

// Who else uses this key? Returns [set, action] or null.
export function keyOwner(bindings, code) {
  for (const set of ['kb1', 'kb2']) for (const a of ACTIONS) if (bindings[set][a].includes(code)) return [set, a];
  return null;
}

// Standard layout for PlayStation pads that the browser does not map (same order as the site's
// shared module, see shared/gamepad.js).
function standard(p) {
  const v = (b) => (b == null ? 0 : typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0));
  const raw = p.buttons.map(v), a = p.axes;
  if (p.mapping === 'standard' || !isPlayStation(p)) { const b = raw.slice(); while (b.length < 17) b.push(0); return { b, a: [a[0] || 0, a[1] || 0] }; }
  const b = new Array(17).fill(0);
  b[0] = raw[1] || 0; b[1] = raw[2] || 0; b[2] = raw[0] || 0; b[3] = raw[3] || 0;
  for (let i = 4; i <= 11; i++) b[i] = raw[i] || 0;
  if (a.length > 9 && a[9] >= -1.05 && a[9] <= 1.05) {
    const i = Math.round((a[9] + 1) * 3.5) % 8;
    b[12] = i === 7 || i <= 1 ? 1 : 0; b[13] = i >= 3 && i <= 5 ? 1 : 0; b[14] = i >= 5 && i <= 7 ? 1 : 0; b[15] = i >= 1 && i <= 3 ? 1 : 0;
  } else for (let i = 12; i <= 15; i++) b[i] = raw[i + 1] || 0;
  return { b, a: [a[0] || 0, a[1] || 0] };
}

export class Input {
  // root: element of the game; ctx: portal context (isActive)
  constructor(root, ctx, opts = {}) {
    this.root = root;
    this.ctx = ctx;
    this.down = new Set();
    this.bind = cleanBindings(opts.bindings);
    this.deadzone = 0.3;
    this.vibrate = true;
    this.pads = new Map(); // index -> { id, kind, label, b, a, prev, t, rest }
    this.touch = { L: 0, R: 0, one: 0 };
    this.lastDevice = 'kb';
    this.onMenu = null; // (action, device) for menus: up down left right ok back pause
    this.onKey = null; // raw key hook while rebinding: (code) => true to swallow
    this.onDevice = null; // (device) whenever the device in use changes
    this.ac = new AbortController();
    const sig = { signal: this.ac.signal };
    addEventListener('keydown', (e) => this.key(e, true), sig);
    addEventListener('keyup', (e) => this.key(e, false), sig);
    addEventListener('blur', () => this.clear(), sig);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); }, sig);
    addEventListener('gamepaddisconnected', (e) => { this.pads.delete(e.gamepad.index); this.onPads?.(); }, sig);
    addEventListener('gamepadconnected', () => this.onPads?.(), sig);
  }

  destroy() { this.ac.abort(); this.clear(); }
  clear() { this.down.clear(); this.touch.L = this.touch.R = this.touch.one = 0; }
  setBindings(b) { this.bind = cleanBindings(b); }

  key(e, isDown) {
    if (!this.ctx.isActive()) { if (!isDown) this.down.delete(e.code); return; }
    const t = e.target;
    const typing = t instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button'].includes(t.type) || t instanceof HTMLTextAreaElement || t?.isContentEditable;
    if (isDown && this.onKey && this.onKey(e.code, e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (typing) return;
    if (isDown) {
      if (!e.repeat) this.use('kb');
      this.down.add(e.code);
      const inGame = this.gameKeys?.();
      if (e.code === 'Escape') { this.onMenu?.(inGame ? 'pause' : 'back', 'kb'); e.preventDefault(); return; }
      if (inGame) {
        if (keyOwner(this.bind, e.code)) e.preventDefault();
        if (e.code === 'KeyP') this.onMenu?.('pause', 'kb');
        return;
      }
      // menus: arrow keys move the focus between the elements of the screen
      const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.code];
      if (dir && !(t instanceof HTMLSelectElement) && !(t instanceof HTMLInputElement && t.type === 'range' && (dir === 'left' || dir === 'right'))) {
        e.preventDefault();
        this.onMenu?.(dir, 'kb');
      }
    } else this.down.delete(e.code);
  }

  use(dev) {
    if (dev !== this.lastDevice) { this.lastDevice = dev; this.onDevice?.(dev); }
  }

  // Read the controllers; once per frame.
  poll(now = performance.now()) {
    let list = [];
    try { list = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { list = []; }
    const inGame = this.gameKeys?.();
    for (const p of list) {
      if (!p || !p.connected || !p.buttons || !p.axes) continue;
      let s = this.pads.get(p.index);
      if (!s || s.id !== p.id) {
        s = { id: p.id, index: p.index, kind: isPlayStation(p) ? 'ps' : 'xbox', label: padLabel(p), pad: p, prev: new Array(17).fill(0), rest: [p.axes[0] || 0, p.axes[1] || 0], t: -1, nav: 0, navDir: '' };
        this.pads.set(p.index, s);
        this.onPads?.();
      }
      s.pad = p;
      const { b, a } = standard(p);
      // a stick that rests away from zero (some devices) is measured from where it rests
      const ax = Math.abs(s.rest[0]) > 0.5 ? 0 : a[0], ay = Math.abs(s.rest[1]) > 0.5 ? 0 : a[1];
      s.b = b; s.ax = ax; s.ay = ay;
      let pressed = -1;
      for (let i = 0; i < 17; i++) if (b[i] > 0.5 && !(s.prev[i] > 0.5)) { pressed = i; break; }
      const moved = Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5;
      if (pressed >= 0 || moved) { s.t = now; this.use(`pad${p.index}`); }
      if (pressed >= 0) this.onPress?.(`pad${p.index}`);
      if (pressed === 9 || pressed === 16) this.onMenu?.(inGame ? 'pause' : 'back', `pad${p.index}`);
      if (!inGame && this.ctx.isActive()) {
        if (pressed === 0) this.onMenu?.('ok', `pad${p.index}`);
        else if (pressed === 1) this.onMenu?.('back', `pad${p.index}`);
        else if (pressed === 4) this.onMenu?.('prev', `pad${p.index}`);
        else if (pressed === 5) this.onMenu?.('next', `pad${p.index}`);
        // d-pad or stick: move the focus, repeated while held
        let dir = b[12] > 0.5 ? 'up' : b[13] > 0.5 ? 'down' : b[14] > 0.5 ? 'left' : b[15] > 0.5 ? 'right' : '';
        if (!dir) dir = ay < -0.6 ? 'up' : ay > 0.6 ? 'down' : ax < -0.6 ? 'left' : ax > 0.6 ? 'right' : '';
        if (dir && (dir !== s.navDir || now > s.nav)) { this.onMenu?.(dir, `pad${p.index}`); s.nav = now + (dir === s.navDir ? 120 : 380); }
        s.navDir = dir;
      }
      s.prev = b;
    }
  }

  padList() { return [...this.pads.values()].filter((s) => s.pad?.connected !== false).sort((x, y) => x.index - y.index); }

  // keys of one device as a bit mask
  bits(dev) {
    if (!dev) return 0;
    if (dev === 'kb') return this.kbBits('kb1') | this.kbBits('kb2');
    if (dev === 'kb1' || dev === 'kb2') return this.kbBits(dev);
    if (dev === 'touch') return this.touch.one;
    if (dev === 'touchL') return this.touch.L;
    if (dev === 'touchR') return this.touch.R;
    if (dev === 'any') return this.kbBits('kb1') | this.kbBits('kb2') | this.touch.one | this.padBits(null);
    if (dev.startsWith('pad')) return this.padBits(+dev.slice(3));
    return 0;
  }

  kbBits(set) {
    if (!this.ctx.isActive()) return 0;
    const B = this.bind[set], d = this.down;
    let m = 0;
    for (const k of B.left) if (d.has(k)) m |= IN_LEFT;
    for (const k of B.right) if (d.has(k)) m |= IN_RIGHT;
    for (const k of B.jump) if (d.has(k)) m |= IN_UP;
    return m;
  }

  padBits(index) {
    let m = 0;
    for (const s of this.pads.values()) {
      if (index != null && s.index !== index) continue;
      if (!s.b) continue;
      const B = this.bind.pad, dz = this.deadzone;
      for (const k of B.left) if (s.b[k] > 0.5) m |= IN_LEFT;
      for (const k of B.right) if (s.b[k] > 0.5) m |= IN_RIGHT;
      for (const k of B.jump) if (s.b[k] > 0.5) m |= IN_UP;
      if (s.ax < -dz) m |= IN_LEFT;
      if (s.ax > dz) m |= IN_RIGHT;
    }
    if ((m & IN_LEFT) && (m & IN_RIGHT)) m &= ~(IN_LEFT | IN_RIGHT);
    return m;
  }

  rumble(dev, strong, weak, ms) {
    if (!this.vibrate || !dev?.startsWith?.('pad')) return;
    const s = this.pads.get(+dev.slice(3)), a = s?.pad?.vibrationActuator;
    if (!a) return;
    try { a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch { /* not offered */ }
  }

  // move the focus in a menu
  static nav(root, dir) { return navMove(root, dir); }
}

// A device's name for menus.
export function deviceName(dev, input) {
  if (dev === 'kb') return 'Tastatur';
  if (dev === 'kb1') return 'Tastatur links (A D W)';
  if (dev === 'kb2') return 'Tastatur rechts (Pfeiltasten)';
  if (dev === 'touch') return 'Touch';
  if (dev === 'touchL') return 'Touch linke Hälfte';
  if (dev === 'touchR') return 'Touch rechte Hälfte';
  if (dev === 'ai') return 'Computer';
  if (dev?.startsWith('pad')) {
    const s = input?.pads.get(+dev.slice(3));
    return s ? `Controller ${s.index + 1}: ${s.label}` : `Controller ${+dev.slice(3) + 1} (nicht verbunden)`;
  }
  return dev || '–';
}
