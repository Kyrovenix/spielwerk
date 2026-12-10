// Flight controls: configurable keys (two per action), a mouse joystick with pointer lock,
// mouse wheel throttle, and controllers through the site's shared gamepad module.
// Axes are smoothed, so tapping a key gives a small deflection and holding it a full one.
import { readPad } from '../../shared/gamepad.js';

export const ACTIONS = [
  { id: 'pitchDown', name: 'Höhenruder: Nase runter', keys: ['KeyW', 'ArrowUp'], hold: true },
  { id: 'pitchUp', name: 'Höhenruder: Nase hoch', keys: ['KeyS', 'ArrowDown'], hold: true },
  { id: 'rollLeft', name: 'Querruder: nach links rollen', keys: ['KeyA', 'ArrowLeft'], hold: true },
  { id: 'rollRight', name: 'Querruder: nach rechts rollen', keys: ['KeyD', 'ArrowRight'], hold: true },
  { id: 'yawLeft', name: 'Seitenruder links', keys: ['KeyQ', ''], hold: true },
  { id: 'yawRight', name: 'Seitenruder rechts', keys: ['KeyE', ''], hold: true },
  { id: 'thrUp', name: 'Schub erhöhen', keys: ['ShiftLeft', 'NumpadAdd'], hold: true },
  { id: 'thrDown', name: 'Schub verringern', keys: ['ControlLeft', 'NumpadSubtract'], hold: true },
  { id: 'brake', name: 'Radbremse', keys: ['Space', ''], hold: true },
  { id: 'gear', name: 'Fahrwerk ein/aus', keys: ['KeyG', ''] },
  { id: 'flaps', name: 'Landeklappen (Stufe weiter)', keys: ['KeyF', ''] },
  { id: 'airbrake', name: 'Luftbremse', keys: ['KeyB', ''] },
  { id: 'trimUp', name: 'Trimmung: Nase hoch', keys: ['KeyU', ''], hold: true },
  { id: 'trimDown', name: 'Trimmung: Nase runter', keys: ['KeyJ', ''], hold: true },
  { id: 'camera', name: 'Kamera wechseln', keys: ['KeyC', ''] },
  { id: 'cockpit', name: 'Cockpitansicht', keys: ['KeyV', ''] },
  { id: 'reset', name: 'Flugzeug zurücksetzen', keys: ['KeyR', ''] },
  { id: 'map', name: 'Karte', keys: ['KeyM', 'Tab'] },
  { id: 'photo', name: 'Foto mit der Bordkamera', keys: ['KeyP', ''] },
  { id: 'drop', name: 'Kiste abwerfen (Quest)', keys: ['KeyO', ''] },
  { id: 'autopilot', name: 'Autopilot', keys: ['KeyX', ''] },
  { id: 'chute', name: 'Fallschirm', keys: ['KeyH', ''] },
  { id: 'lights', name: 'Scheinwerfer', keys: ['KeyL', ''] },
  { id: 'tiltDown', name: 'Schwenkdüsen nach unten', keys: ['KeyK', ''], hold: true },
  { id: 'tiltUp', name: 'Schwenkdüsen nach hinten', keys: ['KeyI', ''], hold: true },
  { id: 'mouse', name: 'Maussteuerung ein/aus', keys: ['KeyN', ''] },
  { id: 'interact', name: 'Flughafen-Menü (im Stand)', keys: ['Enter', ''] },
  { id: 'pause', name: 'Pause', keys: ['Escape', ''] },
];
export const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
export const defaultBindings = () => Object.fromEntries(ACTIONS.map((a) => [a.id, a.keys.slice()]));

const NAMES = { ShiftLeft: 'Shift', ShiftRight: 'Shift rechts', ControlLeft: 'Strg', ControlRight: 'Strg rechts', AltLeft: 'Alt', Space: 'Leertaste', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', NumpadAdd: 'Num +', NumpadSubtract: 'Num −', Backspace: '⌫', PageUp: 'Bild ↑', PageDown: 'Bild ↓', Home: 'Pos1', End: 'Ende', Minus: '-', Equal: '=', Comma: ',', Period: '.' };
let layout = null;
try { navigator.keyboard?.getLayoutMap?.().then((m) => { layout = m; }).catch(() => {}); } catch { /* not supported */ }
export function keyName(code) {
  if (!code) return '–';
  if (NAMES[code]) return NAMES[code];
  if (layout && layout.get(code)) return layout.get(code).toUpperCase();
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

export class Input {
  constructor(el, opts) {
    this.el = el;
    this.opts = opts; // { isActive(), bindings, settings, onAction(id) }
    this.down = new Set();
    this.axes = { pitch: 0, roll: 0, yaw: 0 };
    this.mouse = { on: false, x: 0, y: 0 };
    this.thrDelta = 0;
    this.padActive = false;
    this.padPrev = [];
    this.lastPad = 0;
    this.ac = new AbortController();
    const on = (t, ev, f, o = {}) => t.addEventListener(ev, f, { ...o, signal: this.ac.signal });
    on(window, 'keydown', (e) => this.key(e, true));
    on(window, 'keyup', (e) => this.key(e, false));
    on(window, 'blur', () => this.down.clear());
    // wheel: throttle with mouse steering, camera distance otherwise
    on(el, 'wheel', (e) => { if (!this.enabled) return; e.preventDefault(); if (this.mouse.on) this.thrDelta -= e.deltaY * 0.0012; else this.camZoom += e.deltaY; }, { passive: false });
    this.camZoom = 0;
    on(el, 'mousedown', (e) => {
      if (!this.enabled || !this.mouse.on) return;
      if (document.pointerLockElement !== el) el.requestPointerLock?.();
      void e;
    });
    on(document, 'mousemove', (e) => {
      if (!this.enabled || !this.mouse.on || document.pointerLockElement !== el) return;
      const s = (this.opts.settings().mouseSens || 1) * 0.0035;
      this.mouse.x += e.movementX * s;
      this.mouse.y += e.movementY * s * (this.opts.settings().invertMouse ? -1 : 1);
      const l = Math.hypot(this.mouse.x, this.mouse.y);
      if (l > 1) { this.mouse.x /= l; this.mouse.y /= l; }
    });
    this.enabled = false;
  }

  bindingFor(code) {
    const b = this.opts.bindings();
    const out = [];
    for (const a of ACTIONS) if ((b[a.id] || []).includes(code)) out.push(a.id);
    return out;
  }

  key(e, isDown) {
    if (!this.enabled || !this.opts.isActive()) { if (!isDown) this.down.delete(e.code); return; }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
    if (this.capture && isDown) { e.preventDefault(); this.capture(e.code); return; }
    const acts = this.bindingFor(e.code);
    if (!acts.length) return;
    // keep the browser from scrolling, saving or bookmarking while flying
    e.preventDefault();
    if (isDown) {
      if (this.down.has(e.code)) return;
      this.down.add(e.code);
      for (const a of acts) if (!ACTION[a].hold || a === 'reset') this.opts.onAction(a);
    } else this.down.delete(e.code);
  }

  held(id) {
    const b = this.opts.bindings()[id] || [];
    for (const c of b) if (c && this.down.has(c)) return true;
    return false;
  }

  setMouse(on) {
    this.mouse.on = on;
    this.mouse.x = 0; this.mouse.y = 0;
    if (!on && document.pointerLockElement === this.el) document.exitPointerLock?.();
  }

  // reads everything once per frame: { pitch, roll, yaw, thrRate, brake, trim, tilt }
  update(dt) {
    const st = this.opts.settings();
    const k = (want, cur, up, back) => { const r = Math.abs(want) > Math.abs(cur) || Math.sign(want) !== Math.sign(cur) ? up : back; return cur + Math.max(-r * dt, Math.min(r * dt, want - cur)); };
    const kb = (neg, pos) => (this.held(pos) ? 1 : 0) - (this.held(neg) ? 1 : 0);
    const resp = st.keyResponse || 3.2;
    this.axes.pitch = k(kb('pitchDown', 'pitchUp'), this.axes.pitch, resp, resp * 1.6);
    this.axes.roll = k(kb('rollLeft', 'rollRight'), this.axes.roll, resp * 1.2, resp * 1.8);
    this.axes.yaw = k(kb('yawLeft', 'yawRight'), this.axes.yaw, resp, resp * 1.6);
    let pitch = this.axes.pitch, roll = this.axes.roll, yaw = this.axes.yaw;
    let thr = kb('thrDown', 'thrUp') * 0.5;
    let brake = this.held('brake') ? 1 : 0;
    const trim = kb('trimDown', 'trimUp');
    const tilt = kb('tiltUp', 'tiltDown');
    // mouse joystick: the stick stays where it was moved and slowly returns
    if (this.mouse.on) {
      const c = st.mouseCenter ?? 0.6;
      this.mouse.x -= this.mouse.x * Math.min(1, c * dt);
      this.mouse.y -= this.mouse.y * Math.min(1, c * dt);
      roll = clamp1(roll + this.mouse.x);
      pitch = clamp1(pitch - this.mouse.y);
    }
    // controller
    const p = readPad();
    if (p) {
      if (p.active) { this.padActive = true; this.lastPad = performance.now(); }
      const dz = (v) => (Math.abs(v) < 0.08 ? 0 : (v - Math.sign(v) * 0.08) / 0.92);
      const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.6);
      const lx = curve(dz(p.a[0])), ly = curve(dz(p.a[1])), rx = curve(dz(p.a[2]));
      if (lx || ly) { roll = clamp1(roll + lx); pitch = clamp1(pitch + ly * (st.invertPad ? -1 : 1)); }
      yaw = clamp1(yaw + rx + (p.b[5] || 0) - (p.b[4] || 0));
      thr += (p.b[7] || 0) * 0.6 - (p.b[6] || 0) * 0.6;
      brake = Math.max(brake, p.b[0] > 0.5 ? 1 : 0);
      const edge = (i, act) => { if (p.b[i] > 0.5 && !(this.padPrev[i] > 0.5)) this.opts.onAction(act); };
      if (this.opts.isActive()) {
        edge(1, 'flaps'); edge(2, 'gear'); edge(3, 'camera'); edge(9, 'pause'); edge(8, 'map'); edge(11, 'cockpit'); edge(10, 'photo'); edge(14, 'airbrake'); edge(15, 'interact');
      }
      this.padTrim = (p.b[12] > 0.5 ? 1 : 0) - (p.b[13] > 0.5 ? 1 : 0);
      this.padPrev = p.b.slice();
    } else this.padTrim = 0;
    const thrStep = this.thrDelta;
    this.thrDelta = 0;
    return { pitch, roll, yaw, thrRate: thr, thrStep, brake, trim: trim || this.padTrim, tilt };
  }

  dispose() { this.ac.abort(); if (document.pointerLockElement === this.el) document.exitPointerLock?.(); }
}
const clamp1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
