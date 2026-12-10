// Controllers for the games on the site. The browser lists every joystick-like device it
// knows (a second controller, a radio transmitter, a keyboard with a gamepad mode …), so the
// first entry is often not the controller in the player's hands. This module picks the device
// that was used most recently and reads it in the standard layout, whatever layout the browser
// reports:
//   buttons 0 ✕/A, 1 ○/B, 2 □/X, 3 △/Y, 4 L1, 5 R1, 6 L2, 7 R2, 8 Create/View,
//           9 Options/Menu, 10 L3, 11 R3, 12–15 d-pad up/down/left/right, 16 PS/Home
//   axes    LX, LY, RX, RY (down and right positive)

const state = new Map(); // gamepad index -> { id, rest, prev, t }
let chosen = null;

const PS_ID = /054c|dualsense|dualshock|playstation|wireless controller/i;
export const isPlayStation = (p) => !!p && PS_ID.test(p.id || '');
export const padKind = (p) => (isPlayStation(p) ? 'ps' : 'xbox');

const btnValue = (b) => (b == null ? 0 : typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0));

// d-pad reported as one hat axis (raw HID): -1 up, then clockwise in steps of 2/7; >1 released
function hat(v) {
  if (!(v >= -1.05 && v <= 1.05)) return [0, 0, 0, 0];
  const i = Math.round((v + 1) * 3.5) % 8;
  return [i === 7 || i <= 1 ? 1 : 0, i >= 3 && i <= 5 ? 1 : 0, i >= 5 && i <= 7 ? 1 : 0, i >= 1 && i <= 3 ? 1 : 0];
}

// Buttons and sticks in the standard layout.
function toStandard(p) {
  const raw = p.buttons.map(btnValue), a = p.axes;
  if (p.mapping === 'standard' || !isPlayStation(p)) {
    const b = raw.slice();
    while (b.length < 17) b.push(0);
    return { b, a: [a[0] || 0, a[1] || 0, a[2] || 0, a[3] || 0] };
  }
  // PlayStation pad without the browser's mapping: □ ✕ ○ △ L1 R1 L2 R2 Create Options L3 R3 PS,
  // right stick on axes 2 and 5 when there are six or more (3 and 4 are the triggers)
  const b = new Array(17).fill(0);
  b[0] = raw[1] || 0; b[1] = raw[2] || 0; b[2] = raw[0] || 0; b[3] = raw[3] || 0;
  for (let i = 4; i <= 11; i++) b[i] = raw[i] || 0;
  b[16] = raw[12] || 0;
  if (a.length > 9) { const d = hat(a[9]); b[12] = d[0]; b[13] = d[1]; b[14] = d[2]; b[15] = d[3]; }
  else for (let i = 12; i <= 15; i++) b[i] = raw[i + 1] || 0;
  return { b, a: [a[0] || 0, a[1] || 0, a[2] || 0, (a.length >= 6 ? a[5] : a[3]) || 0] };
}

// Reads all connected devices once per frame and returns the one in use:
// { pad, kind, b, a, active } or null. `active`: a button went down or a stick left its rest
// position in this frame, so the game can switch its hints to the controller.
export function readPad(now = performance.now()) {
  let list = [];
  try { list = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { list = []; }
  let best = null, bestKey = null, bestActive = false;
  for (const p of list) {
    if (!p || !p.connected || !p.buttons || !p.axes) continue;
    let s = state.get(p.index);
    if (!s || s.id !== p.id) {
      // first sight: whatever the axes show now counts as rest (triggers rest at -1, a radio
      // transmitter's throttle wherever it was left)
      s = { id: p.id, rest: p.axes.slice(), prev: p.buttons.map(btnValue), t: -1 };
      state.set(p.index, s);
    }
    const raw = p.buttons.map(btnValue);
    let act = false;
    for (let i = 0; i < raw.length; i++) if (raw[i] > 0.5 && !(s.prev[i] > 0.5)) act = true;
    for (let i = 0; i < p.axes.length; i++) if (Math.abs((p.axes[i] || 0) - (s.rest[i] || 0)) > 0.35) act = true;
    s.prev = raw;
    if (act) s.t = now;
    // most recently used first; a never used device: standard layout, then PlayStation
    const key = [s.t, p.mapping === 'standard' ? 1 : 0, isPlayStation(p) ? 1 : 0, -p.index];
    let better = !bestKey;
    if (bestKey) for (let i = 0; i < key.length; i++) { if (key[i] !== bestKey[i]) { better = key[i] > bestKey[i]; break; } }
    if (better) { best = p; bestKey = key; bestActive = act; }
  }
  chosen = best;
  if (!best) return null;
  const { b, a } = toStandard(best);
  return { pad: best, kind: padKind(best), b, a, active: bestActive };
}

// The device picked in the last readPad() call (for rumble).
export const currentPad = () => chosen;

export function rumble(strong, weak, ms) {
  const a = chosen?.vibrationActuator;
  if (!a) return;
  try { a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch { /* unsupported */ }
}

// Short label of the device for settings screens.
export function padLabel(p) {
  if (!p) return '';
  const name = isPlayStation(p) ? (/0ce6|0df2|dualsense/i.test(p.id) ? 'DualSense (PS5)' : 'PlayStation-Controller') : (p.id || 'Controller').replace(/\s*\(.*$/, '').slice(0, 40);
  return p.mapping === 'standard' ? name : `${name}, eigene Belegung`;
}

// Moves focus to the nearest focusable element in a direction inside `root` (menus with the
// d-pad or the left stick).
export function navMove(root, dir) {
  const els = [...root.querySelectorAll('button:not([disabled]), input:not([type="hidden"]), select, [data-nav]')].filter((e) => {
    if (e.closest('[hidden]')) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  if (!els.length) return null;
  const cur = document.activeElement;
  if (!cur || !els.includes(cur)) { els[0].focus(); return els[0]; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  let best = null, bs = Infinity;
  for (const e of els) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
    const along = dx * v[0] + dy * v[1];
    if (along <= 4) continue;
    const score = along + Math.abs(dx * v[1] - dy * v[0]) * 2.2;
    if (score < bs) { bs = score; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView?.({ block: 'nearest' }); }
  return best;
}
