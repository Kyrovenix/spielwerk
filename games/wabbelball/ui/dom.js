// Small helpers to build the screens without a framework. Text always goes in as text, never as
// HTML, so names from other players cannot inject markup. Icons are fixed SVG strings.
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'style') Object.assign(el.style, v);
      else if (k === 'data') Object.assign(el.dataset, v);
      else if (k === 'svg') el.innerHTML = ICONS[v] || '';
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

const sv = (p, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
export const ICONS = {
  play: sv('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'),
  single: sv('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  local: sv('<circle cx="8" cy="9" r="3.2"/><circle cx="16.5" cy="9" r="3.2"/><path d="M2.5 20c1-3.4 3-5 5.5-5s4.5 1.6 5.5 5M11 20c1-3.4 3-5 5.5-5s4.5 1.6 5.5 5"/>'),
  online: sv('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>'),
  training: sv('<path d="M4 18l5-5 3 3 8-8"/><path d="M15 8h5v5"/>'),
  custom: sv('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.7-.9 1.4-1.9-.4-1.2.4-2.1 1.6-2.1H17a4 4 0 0 0 4-4c0-5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15" cy="7.5" r="1.2" fill="currentColor"/>'),
  progress: sv('<path d="M12 3l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.3 6.6 19.2l1.2-5.9L3.4 9.2l6-.7z"/>'),
  stats: sv('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  replays: sv('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>'),
  settings: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  help: sv('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.3-2.5 3.9"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/>'),
  exit: sv('<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"/>'),
  back: sv('<path d="M15 5l-7 7 7 7"/>'),
  pause: sv('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
  lock: sv('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  left: sv('<path d="M15 5l-7 7 7 7" stroke-width="3"/>'),
  right: sv('<path d="M9 5l7 7-7 7" stroke-width="3"/>'),
  jump: sv('<path d="M5 14l7-7 7 7" stroke-width="3"/><path d="M8 19h8" stroke-width="3"/>'),
  copy: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  trash: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  heart: sv('<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/>'),
  heartOn: sv('<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z" fill="currentColor"/>'),
  trophy: sv('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 20h8M10 17h4"/>'),
  medal: sv('<circle cx="12" cy="14" r="6"/><path d="M8 3l4 5 4-5"/><path d="M12 11.5l.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="currentColor"/>'),
  secret: sv('<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16v.5"/>'),
  rewind: sv('<path d="M11 6l-7 6 7 6zM20 6l-7 6 7 6z" fill="currentColor"/>'),
  ffwd: sv('<path d="M13 6l7 6-7 6zM4 6l7 6-7 6z" fill="currentColor"/>'),
  start: sv('<path d="M6 5v14"/><path d="M18 6l-9 6 9 6z" fill="currentColor"/>'),
  share: sv('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  search: sv('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),
  wifi: sv('<path d="M2.5 9a14 14 0 0 1 19 0M6 12.5a9 9 0 0 1 12 0M9.5 16a4 4 0 0 1 5 0"/><circle cx="12" cy="19" r=".8" fill="currentColor"/>'),
  ball: sv('<circle cx="12" cy="12" r="9"/><path d="M12 3c-2 3-2 6 0 9s2 6 0 9M3.5 9c3 1 6 1 8.5-1s5.5-2 8.5-1M3.5 15c3-1 6-1 8.5 1s5.5 2 8.5 1"/>'),
};

export const icon = (name, cls) => h('span', { class: cls || 'wb-ic', svg: name, 'aria-hidden': 'true', style: { display: 'inline-flex' } });

// ---------- controls ----------
export function toggle(on, onChange, label) {
  const b = h('button', { type: 'button', class: 'wb-sw', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label });
  b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); onChange(v); });
  return b;
}

export function seg(options, value, onChange, label) {
  const g = h('div', { class: 'wb-seg', role: 'radiogroup', 'aria-label': label });
  const set = (v) => { for (const b of g.children) b.setAttribute('aria-checked', String(b.dataset.v === String(v))); };
  for (const [v, l] of options) {
    g.append(h('button', { type: 'button', role: 'radio', data: { v: String(v) }, text: l, on: { click: () => { set(v); onChange(v); } } }));
  }
  set(value);
  g.set = set;
  return g;
}

export function range(min, max, step, value, onInput, fmt = (v) => String(v), label = '') {
  const out = h('output', { text: fmt(value) });
  const inp = h('input', { type: 'range', min, max, step, value, 'aria-label': label });
  inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); onInput(+inp.value); });
  return h('div', { class: 'wb-range' }, inp, out);
}

export function select(options, value, onChange, label) {
  const s = h('select', { class: 'wb-select', 'aria-label': label });
  for (const [v, l, dis] of options) s.append(h('option', { value: v, text: l, disabled: !!dis }));
  s.value = value;
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

export function field(label, control, hint) {
  const id = `wbf${Math.random().toString(36).slice(2, 8)}`;
  if (control && !control.id && /^(INPUT|SELECT|TEXTAREA)$/.test(control.tagName)) control.id = id;
  const lab = control && control.id === id ? h('label', { for: id, text: label }) : h('span', { class: 'wb-lbl', text: label });
  return h('div', { class: 'wb-field' }, lab, control, hint ? h('small', { text: hint }) : null);
}

export function tabs(list, active, onChange) {
  const t = h('div', { class: 'wb-tabs', role: 'tablist' });
  const set = (id) => { for (const b of t.children) b.setAttribute('aria-selected', String(b.dataset.id === id)); };
  for (const [id, label] of list) t.append(h('button', { type: 'button', role: 'tab', data: { id }, text: label, on: { click: () => { set(id); onChange(id); } } }));
  set(active);
  t.set = set;
  return t;
}

export function button(label, onClick, cls = '', iconName = null, attrs = {}) {
  return h('button', { type: 'button', class: `wb-btn ${cls}`.trim(), on: { click: onClick }, ...attrs }, iconName ? icon(iconName) : null, label);
}

export const clear = (el) => { while (el.firstChild) el.firstChild.remove(); };
