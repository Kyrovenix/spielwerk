// Small DOM helpers. Text always goes in as text (textContent), never as HTML, so names and meme
// texts of other players can not inject anything.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v; // only for own, constant markup (icons)
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

// like el.append, but skips null, undefined and false (conditional children)
export const put = (el, ...kids) => { add(el, kids); return el; };

export const clear = (el) => { while (el.firstChild) el.firstChild.remove(); return el; };

// constant icons (own drawings, 24 x 24)
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.7-2.5 2.2-2.5 4M12 17h.01"/>',
  exit: '<path d="M10 17l-5-5 5-5M5 12h11M14 4h5v16h-5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  kick: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 8l5 5M22 8l-5 5"/>',
  dots: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
  italic: '<path d="M14 5h-4M14 19h-4M15 5l-6 14"/>',
  alignL: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
  alignC: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
  alignR: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
  dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>',
  front: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 12V5a1 1 0 0 1 1-1h7"/>',
  handshake: '<path d="M2 12l4-4 4 2 4-2 4 2 4 4"/><path d="M7 13l3 3 2-1 2 2 3-3"/>',
  arrowUp: '<path d="M12 3l9 10h-6v8H9v-8H3z"/>',
  arrowDown: '<path d="M12 21l9-10h-6V3H9v8H3z"/>',
  dot: '<circle cx="12" cy="12" r="5"/>',
};
export const icon = (name, filled = false) => `<svg viewBox="0 0 24 24" aria-hidden="true"${filled ? ' style="fill:currentColor;stroke:none"' : ''}>${P[name] || ''}</svg>`;

export function button(label, onClick, cls = '', ic = null, attrs = {}) {
  return h('button', { type: 'button', class: `ma-btn ${cls}`, onclick: onClick, ...attrs }, ic ? h('span', { html: icon(ic), style: { display: 'contents' } }) : null, label);
}
export function iconButton(name, label, onClick, attrs = {}) {
  return h('button', { type: 'button', class: 'ma-ibtn', 'aria-label': label, title: label, onclick: onClick, html: icon(name), ...attrs });
}
export function sw(on, onChange, attrs = {}) {
  const b = h('button', { type: 'button', class: 'ma-switch', role: 'switch', 'aria-checked': String(!!on), ...attrs });
  b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); onChange(v); });
  return b;
}
export function seg(options, value, onChange, attrs = {}) {
  const box = h('div', { class: 'ma-seg', role: 'group', ...attrs });
  for (const [v, l, dis] of options) {
    const b = h('button', { type: 'button', 'aria-pressed': String(v === value), disabled: !!dis, text: l });
    b.addEventListener('click', () => { [...box.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b))); onChange(v); });
    box.append(b);
  }
  return box;
}
export function stepper(value, [lo, hi], step, fmt, onChange, disabled = false) {
  let v = value;
  const out = h('b', { text: fmt(v) });
  const minus = h('button', { type: 'button', 'aria-label': '−', text: '−', disabled: disabled || v <= lo });
  const plus = h('button', { type: 'button', 'aria-label': '+', text: '+', disabled: disabled || v >= hi });
  const set = (nv) => { v = Math.max(lo, Math.min(hi, nv)); out.textContent = fmt(v); minus.disabled = disabled || v <= lo; plus.disabled = disabled || v >= hi; onChange(v); };
  minus.addEventListener('click', () => set(v - step));
  plus.addEventListener('click', () => set(v + step));
  return h('span', { class: 'ma-stepper' }, minus, out, plus);
}

export const fmtPts = (n) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(Math.round(n)).toLocaleString('de-CH')}`;
export const fmtNum = (n) => Math.round(n).toLocaleString('de-CH');
export const ptsClass = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : 'zero');

// counts a number up or down in an element (skipped with less motion)
export function countTo(el, from, to, ms = 900, fmt = fmtNum, calm = false) {
  if (calm || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 3;
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
