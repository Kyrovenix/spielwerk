// Keyboard, gamepad (standard mapping: PlayStation, Xbox, Switch Pro) and touch, merged into
// one analog driving input plus edge-triggered actions for menus.
import { clamp } from './common.js';

// Standard Gamepad mapping indices
const B = { A: 0, B: 1, X: 2, Y: 3, L1: 4, R1: 5, L2: 6, R2: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class Input {
  constructor() {
    this.keys = new Set();
    this.last = 'kb'; // 'kb' | 'pad' | 'touch' — last device the player used, for button hints
    this.padPrev = [];
    this.padName = '';
    this.stickRep = { dir: null, t: 0 };
    this.touch = { steer: 0, gas: 0, brake: 0 };
    this.deadzone = 0.1;
    this.onDevice = null;
  }

  setLast(d) {
    if (this.last === d) return;
    this.last = d;
    this.onDevice?.(d);
  }

  pad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of list) if (p && p.connected && p.mapping === 'standard') return p;
    for (const p of list) if (p && p.connected) return p;
    return null;
  }

  static padKind(p) {
    const id = (p?.id || '').toLowerCase();
    if (/054c|dualsense|dualshock|playstation|wireless controller/.test(id)) return 'ps';
    return 'xbox';
  }

  // Analog driving input for this frame.
  drive() {
    const k = this.keys;
    const left = k.has('KeyA') || k.has('ArrowLeft'), right = k.has('KeyD') || k.has('ArrowRight');
    let throttle = k.has('KeyW') || k.has('ArrowUp') ? 1 : 0;
    let brake = k.has('KeyS') || k.has('ArrowDown') ? 1 : 0;
    let steer = (right ? 1 : 0) - (left ? 1 : 0);

    const p = this.pad();
    if (p) {
      const btn = (i) => p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0;
      const x = p.axes[0] || 0, dz = this.deadzone;
      const ax = Math.abs(x) < dz ? 0 : Math.sign(x) * ((Math.abs(x) - dz) / (1 - dz));
      // slight curve: fine control near the centre, full lock at the edge
      const ps = Math.sign(ax) * Math.pow(Math.abs(ax), 1.35);
      const dpad = (btn(B.RIGHT) > 0.5 ? 1 : 0) - (btn(B.LEFT) > 0.5 ? 1 : 0);
      const pt = Math.max(btn(B.R2), btn(B.A));
      const pb = Math.max(btn(B.L2), btn(B.X));
      if (Math.abs(ps) > 0.02 || dpad || pt > 0.05 || pb > 0.05) this.setLast('pad');
      if (Math.abs(ps) > Math.abs(steer)) steer = ps;
      if (dpad) steer = dpad;
      throttle = Math.max(throttle, pt);
      brake = Math.max(brake, pb);
    }

    const t = this.touch;
    if (t.gas || t.brake || t.steer) {
      throttle = Math.max(throttle, t.gas);
      brake = Math.max(brake, t.brake);
      if (Math.abs(t.steer) > Math.abs(steer)) steer = t.steer;
    }
    return { throttle, brake, steer: clamp(steer, -1, 1) };
  }

  // Edge-triggered gamepad actions, translated to keyboard codes so one handler serves both.
  // inRace: in the race the face buttons drive instead of navigating.
  padActions(inRace, dt) {
    const p = this.pad(), out = [];
    if (!p) { this.padPrev = []; return out; }
    if (p.id !== this.padName) { this.padName = p.id; this.kind = Input.padKind(p); }
    const now = p.buttons.map((b) => (b ? b.pressed || b.value > 0.5 : false));
    const down = (i) => now[i] && !this.padPrev[i];
    if (now.some(Boolean)) this.setLast('pad');
    if (inRace) {
      if (down(B.Y)) out.push('Enter');
      if (down(B.SELECT)) out.push('KeyR');
      if (down(B.START)) out.push('Escape');
      if (down(B.R1) || down(B.L1)) out.push('KeyC');
      if (down(B.B)) out.push('PadBack');
    } else {
      if (down(B.A)) out.push('PadOk');
      if (down(B.B)) out.push('PadBack');
      if (down(B.START)) out.push('PadStart');
      if (down(B.Y)) out.push('PadY');
      if (down(B.X)) out.push('PadX');
      if (down(B.L1)) out.push('PadL1');
      if (down(B.R1)) out.push('PadR1');
      if (down(B.UP)) out.push('ArrowUp');
      if (down(B.DOWN)) out.push('ArrowDown');
      if (down(B.LEFT)) out.push('ArrowLeft');
      if (down(B.RIGHT)) out.push('ArrowRight');
      // left stick as a d-pad with key repeat
      const x = p.axes[0] || 0, y = p.axes[1] || 0;
      let dir = null;
      if (Math.max(Math.abs(x), Math.abs(y)) > 0.6) dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'ArrowRight' : 'ArrowLeft') : (y > 0 ? 'ArrowDown' : 'ArrowUp');
      const r = this.stickRep;
      if (dir !== r.dir) { r.dir = dir; r.t = 0.38; if (dir) { out.push(dir); this.setLast('pad'); } }
      else if (dir && (r.t -= dt) <= 0) { r.t = 0.11; out.push(dir); }
    }
    this.padPrev = now;
    return out;
  }
}

// Button labels per device, for hints in menus and the HUD.
export function glyph(kind, action) {
  const ps = { gas: 'R2', brake: 'L2', cp: '△', restart: 'Create', pause: 'Options', cam: 'R1', ok: '✕', back: '○', steer: 'L-Stick' };
  const xb = { gas: 'RT', brake: 'LT', cp: 'Y', restart: 'View', pause: 'Menu', cam: 'RB', ok: 'A', back: 'B', steer: 'L-Stick' };
  return (kind === 'ps' ? ps : xb)[action];
}

// Spatial navigation for gamepad and arrow keys in menus: moves focus to the nearest
// focusable element in the given direction inside `root`.
export function navMove(root, dir) {
  const els = [...root.querySelectorAll('button:not([disabled]), input, select, textarea, [data-nav]')].filter((e) => {
    if (e.closest('[hidden]')) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  if (!els.length) return null;
  const cur = document.activeElement;
  if (!cur || !root.contains(cur) || cur === document.body) { els[0].focus(); return els[0]; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const v = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[dir];
  let best = null, bs = Infinity;
  for (const e of els) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
    const along = dx * v[0] + dy * v[1];
    if (along <= 4) continue;
    const across = Math.abs(dx * v[1] - dy * v[0]);
    const score = along + across * 2.2;
    if (score < bs) { bs = score; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView?.({ block: 'nearest' }); }
  return best;
}
