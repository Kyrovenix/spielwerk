// Touch buttons. One player: the left half of the screen moves (left or right of the middle of
// the two arrow buttons), the right half jumps. Two players on a tablet: each gets one half with
// its own buttons (outer quarter moves, inner quarter jumps). Every finger is followed on its own,
// so moving and jumping at the same time works, and sliding a finger from one arrow to the other
// changes the direction without lifting it.
import { IN_LEFT, IN_RIGHT, IN_UP } from '../core/constants.js';
import { h, ICONS } from '../ui/dom.js';

export class TouchPad {
  constructor(parent, input) {
    this.input = input;
    this.mode = 'off';
    this.swap = false;
    this.fingers = new Map(); // pointerId -> { zone, x }
    this.el = h('div', { class: 'wb-touch', hidden: true, 'aria-hidden': 'true' });
    parent.append(this.el);
    const opt = { passive: false };
    this.el.addEventListener('pointerdown', (e) => this.down(e), opt);
    this.el.addEventListener('pointermove', (e) => this.move(e), opt);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) this.el.addEventListener(ev, (e) => this.up(e), opt);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // mode: 'off' | 'one' | 'two'
  set(mode, { swap = false, size = 1, opacity = 0.55 } = {}) {
    this.mode = mode; this.swap = swap;
    this.el.style.setProperty('--ts', size);
    this.el.style.setProperty('--to', opacity);
    this.el.hidden = mode === 'off';
    this.fingers.clear();
    this.build();
    this.apply();
  }

  build() {
    this.el.textContent = '';
    this.btn = {};
    const B = (key, cls, iconName, style) => { const b = h('div', { class: `wb-tbtn ${cls}`, style }); b.innerHTML = ICONS[iconName]; this.el.append(b); this.btn[key] = b; };
    const pad = 'max(14px, env(safe-area-inset-bottom))', side = 'max(14px, env(safe-area-inset-left))', sideR = 'max(14px, env(safe-area-inset-right))';
    if (this.mode === 'one') {
      const mvLeft = !this.swap;
      if (mvLeft) {
        B('l1', '', 'left', { left: side, bottom: pad });
        B('r1', '', 'right', { left: `calc(${side} + 92px * var(--ts, 1))`, bottom: pad });
        B('j1', 'wb-jump', 'jump', { right: sideR, bottom: pad });
      } else {
        B('j1', 'wb-jump', 'jump', { left: side, bottom: pad });
        B('l1', '', 'left', { right: `calc(${sideR} + 92px * var(--ts, 1))`, bottom: pad });
        B('r1', '', 'right', { right: sideR, bottom: pad });
      }
    } else if (this.mode === 'two') {
      this.el.append(h('div', { class: 'wb-tzone wb-p1', style: { left: 0, width: '50%' } }));
      B('l1', '', 'left', { left: side, bottom: pad });
      B('r1', '', 'right', { left: `calc(${side} + 88px * var(--ts, 1))`, bottom: pad });
      B('j1', 'wb-jump', 'jump', { left: 'calc(50% - 120px * var(--ts, 1))', bottom: pad });
      B('j2', 'wb-jump', 'jump', { right: 'calc(50% - 120px * var(--ts, 1))', bottom: pad });
      B('l2', '', 'left', { right: `calc(${sideR} + 88px * var(--ts, 1))`, bottom: pad });
      B('r2', '', 'right', { right: sideR, bottom: pad });
    }
  }

  // which part of the screen a finger at x (0..1 of the width) belongs to
  zoneAt(fx) {
    if (this.mode === 'one') return (fx < 0.5) !== this.swap ? 'mv1' : 'jp1';
    if (fx < 0.25) return 'mv1';
    if (fx < 0.5) return 'jp1';
    if (fx < 0.75) return 'jp2';
    return 'mv2';
  }

  // the middle between the two arrow buttons of a player (screen x)
  split(pl) {
    const l = this.btn?.[`l${pl}`], r = this.btn?.[`r${pl}`];
    if (!l || !r) return 0;
    const a = l.getBoundingClientRect(), b = r.getBoundingClientRect();
    return (a.left + a.width / 2 + b.left + b.width / 2) / 2;
  }

  down(e) {
    if (this.mode === 'off') return;
    e.preventDefault();
    this.input.use(this.mode === 'one' ? 'touch' : 'touchL');
    try { this.el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const r = this.el.getBoundingClientRect();
    const zone = this.zoneAt((e.clientX - r.left) / Math.max(1, r.width));
    this.fingers.set(e.pointerId, { zone, x: e.clientX });
    this.apply();
  }
  move(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    f.x = e.clientX;
    this.apply();
  }
  up(e) {
    if (!this.fingers.delete(e.pointerId)) return;
    this.apply();
  }
  release() { this.fingers.clear(); this.apply(); }

  apply() {
    let a = 0, b = 0;
    const s1 = this.split(1), s2 = this.split(2);
    for (const f of this.fingers.values()) {
      if (f.zone === 'mv1') a |= f.x < s1 ? IN_LEFT : IN_RIGHT;
      else if (f.zone === 'jp1') a |= IN_UP;
      else if (f.zone === 'mv2') b |= f.x < s2 ? IN_LEFT : IN_RIGHT;
      else if (f.zone === 'jp2') b |= IN_UP;
    }
    if ((a & 3) === 3) a &= ~3;
    if ((b & 3) === 3) b &= ~3;
    const t = this.input.touch;
    if (this.mode === 'one') { t.one = a; t.L = 0; t.R = 0; } else { t.L = a; t.R = b; t.one = 0; }
    if (this.btn) {
      const on = (k, v) => this.btn[k]?.classList.toggle('wb-on', !!v);
      on('l1', a & IN_LEFT); on('r1', a & IN_RIGHT); on('j1', a & IN_UP);
      on('l2', b & IN_LEFT); on('r2', b & IN_RIGHT); on('j2', b & IN_UP);
    }
  }

  destroy() { this.el.remove(); this.fingers.clear(); }
}
