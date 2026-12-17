// Spielwerk game UI: one look for the menus of all games, with room for each game's own colour.
//
// What it is: design values (CSS custom properties) and a small set of components (buttons, panels,
// dialogs, messages, switches, sliders, selects, tooltips, loading indicator, result head, connection
// line), all scoped under the class `swg` on a game's root element, so nothing reaches the site or
// another game. The reference is the menu of Rope Physics: one clear main action, calm translucent
// ("glass") buttons with generous rounding, Spielwerk's fonts, the accent colour used sparingly.
//
// How a game uses it (see docs/designsystem.md):
//   import { useTheme, dialog, toast } from '../../shared/ui/theme.js';
//   const theme = useTheme(root, { accent: '#6cc04a', accentInk: '#0b1a08' });   // on mount
//   … <button class="swg-btn is-primary">Spielen</button> …
//   theme.release();                                                               // on unmount
// A game that keeps its own classes can still read the values: var(--swg-r-m), var(--swg-font) …
//
// Rough split: about 60 % shared (fonts, rounding, spacing, buttons, panels, dialogs, focus, motion)
// and 40 % per game (accent colour, its title treatment, its own scenes and HUD).

const STYLE_ID = 'swg-theme';
let users = 0;

export const TOKENS = {
  font: "'Archivo', 'Segoe UI', system-ui, -apple-system, sans-serif",
  fontDisplay: "'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif",
  fontCond: "'Barlow Condensed', 'Archivo', 'Arial Narrow', sans-serif",
  accent: '#ffd23a', accentInk: '#201800',
};

export const CSS = `
.swg {
  --swg-font: ${TOKENS.font};
  --swg-font-display: ${TOKENS.fontDisplay};
  --swg-font-cond: ${TOKENS.fontCond};
  --swg-fg: #f2f6fc; --swg-fg-2: #c3cfe2; --swg-fg-3: #8394b0;
  --swg-bg: #0b1220;
  --swg-glass: rgba(12, 20, 36, 0.72); --swg-glass-hi: rgba(30, 44, 70, 0.86);
  --swg-card-1: rgba(26, 38, 62, 0.96); --swg-card-2: rgba(14, 22, 38, 0.97);
  --swg-fill: rgba(255, 255, 255, 0.07); --swg-fill-hi: rgba(255, 255, 255, 0.13);
  --swg-line: rgba(255, 255, 255, 0.14); --swg-line-2: rgba(255, 255, 255, 0.26);
  --swg-accent: ${TOKENS.accent}; --swg-accent-ink: ${TOKENS.accentInk};
  --swg-good: #3fd18b; --swg-bad: #ff6a5a; --swg-warn: #ffb547;
  --swg-r-xs: 6px; --swg-r-s: 10px; --swg-r-m: 14px; --swg-r-l: 18px; --swg-r-xl: 22px; --swg-r-pill: 999px;
  --swg-gap: 10px; --swg-pad: 16px;
  --swg-shadow-1: 0 6px 18px rgba(0, 0, 0, 0.32); --swg-shadow-2: 0 18px 44px rgba(0, 0, 0, 0.45); --swg-shadow-3: 0 30px 80px rgba(0, 0, 0, 0.55);
  --swg-ease: cubic-bezier(.2, .8, .2, 1); --swg-pop: cubic-bezier(.2, 1.4, .4, 1); --swg-t: 140ms;
  --swg-btn-h: 50px; --swg-btn-h-s: 40px;
}
.swg :focus-visible { outline: 3px solid var(--swg-accent); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .swg, .swg * { --swg-t: 1ms; } .swg .swg-dialog, .swg .swg-toast { animation: none !important; } }

/* ---------- type ---------- */
.swg .swg-title { margin: 0; font-family: var(--swg-font-display); font-weight: 900; text-transform: uppercase; letter-spacing: .02em; line-height: .92; text-wrap: balance; }
.swg .swg-title b, .swg .swg-title em { color: var(--swg-accent); font-style: normal; font-weight: inherit; }
.swg .swg-eyebrow { font: 700 11px/1.2 var(--swg-font); letter-spacing: .16em; text-transform: uppercase; color: var(--swg-fg-3); }
.swg .swg-muted { color: var(--swg-fg-2); }

/* ---------- buttons ---------- */
.swg .swg-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: var(--swg-btn-h); padding: 0 18px;
  border-radius: var(--swg-r-m); border: 1px solid var(--swg-line); background: var(--swg-fill); color: var(--swg-fg);
  font: 750 16px/1.1 var(--swg-font); cursor: pointer; text-decoration: none; white-space: nowrap;
  transition: background var(--swg-t) var(--swg-ease), border-color var(--swg-t), transform 80ms, filter var(--swg-t); }
.swg .swg-btn:hover { background: var(--swg-fill-hi); border-color: var(--swg-line-2); }
.swg .swg-btn:active { transform: scale(.97); }
.swg .swg-btn[disabled], .swg .swg-btn[aria-disabled="true"] { opacity: .45; cursor: default; transform: none; }
.swg .swg-btn.is-primary { background: var(--swg-accent); color: var(--swg-accent-ink); border-color: transparent;
  font: 900 22px/1 var(--swg-font-display); text-transform: uppercase; letter-spacing: .03em; }
.swg .swg-btn.is-primary:hover { filter: brightness(1.08); background: var(--swg-accent); }
.swg .swg-btn.is-ghost { background: transparent; }
.swg .swg-btn.is-danger { background: rgba(255, 106, 90, .16); border-color: rgba(255, 106, 90, .5); }
.swg .swg-btn.is-small { min-height: var(--swg-btn-h-s); padding: 0 14px; font-size: 14px; border-radius: var(--swg-r-s); }
.swg .swg-btn.is-pill { border-radius: var(--swg-r-pill); }
.swg .swg-btn svg { width: 18px; height: 18px; flex: none; }
.swg .swg-iconbtn { display: inline-grid; place-items: center; min-width: 46px; height: 46px; padding: 0 12px; border-radius: var(--swg-r-m);
  border: 1px solid var(--swg-line); background: var(--swg-glass); color: var(--swg-fg); cursor: pointer;
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); transition: background var(--swg-t); }
.swg .swg-iconbtn:hover { background: var(--swg-glass-hi); }
.swg .swg-actions { display: flex; flex-wrap: wrap; gap: var(--swg-gap); justify-content: center; }
.swg .swg-actions > * { flex: 1 1 140px; }

/* ---------- surfaces ---------- */
.swg .swg-panel { padding: var(--swg-pad); border-radius: var(--swg-r-l); border: 1px solid var(--swg-line); background: var(--swg-glass);
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
.swg .swg-card { padding: 22px; border-radius: var(--swg-r-xl); border: 1px solid rgba(255, 255, 255, .12);
  background: linear-gradient(180deg, var(--swg-card-1), var(--swg-card-2)); box-shadow: var(--swg-shadow-3); }

/* ---------- dialog ---------- */
.swg .swg-backdrop { position: absolute; inset: 0; z-index: 60; display: grid; place-items: center; padding: 16px;
  background: rgba(5, 9, 18, .62); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.swg .swg-dialog { width: min(440px, 100%); max-height: 100%; overflow: auto; display: grid; gap: 14px; text-align: center; color: var(--swg-fg);
  font: 400 15px/1.45 var(--swg-font); animation: swg-pop .28s var(--swg-pop); }
.swg .swg-dialog h2 { margin: 0; font: 900 clamp(30px, 5vw, 42px)/.95 var(--swg-font-display); text-transform: uppercase; letter-spacing: .02em; }
.swg .swg-dialog p { margin: 0; color: var(--swg-fg-2); }
@keyframes swg-pop { from { transform: scale(.88); opacity: 0; } }

/* ---------- messages ---------- */
.swg .swg-toasts { position: absolute; left: 50%; top: max(12px, env(safe-area-inset-top, 0px)); transform: translateX(-50%); z-index: 70;
  display: grid; gap: 6px; justify-items: center; pointer-events: none; width: min(560px, calc(100% - 24px)); }
.swg .swg-toast { padding: 10px 16px; border-radius: var(--swg-r-m); background: rgba(10, 16, 30, .9); border: 1px solid var(--swg-line);
  color: var(--swg-fg); font: 650 14px/1.35 var(--swg-font); box-shadow: var(--swg-shadow-1); text-align: center; animation: swg-down .25s var(--swg-ease); }
.swg .swg-toast.is-good { border-color: rgba(63, 209, 139, .6); } .swg .swg-toast.is-bad { border-color: rgba(255, 106, 90, .6); }
.swg .swg-toast.is-accent { border-color: var(--swg-accent); }
@keyframes swg-down { from { transform: translateY(-8px); opacity: 0; } }

/* ---------- form controls ---------- */
.swg .swg-switch { appearance: none; -webkit-appearance: none; position: relative; width: 46px; height: 26px; border-radius: 99px; flex: none;
  background: rgba(255, 255, 255, .18); cursor: pointer; transition: background var(--swg-t); margin: 0; }
.swg .swg-switch::after { content: ""; position: absolute; left: 3px; top: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, .35); transition: transform var(--swg-t) var(--swg-ease); }
.swg .swg-switch:checked { background: var(--swg-accent); }
.swg .swg-switch:checked::after { transform: translateX(20px); }
.swg .swg-range { appearance: none; -webkit-appearance: none; width: 100%; height: 26px; background: transparent; cursor: pointer; margin: 0; }
.swg .swg-range::-webkit-slider-runnable-track { height: 6px; border-radius: 99px; background: rgba(255, 255, 255, .18); }
.swg .swg-range::-moz-range-track { height: 6px; border-radius: 99px; background: rgba(255, 255, 255, .18); }
.swg .swg-range::-moz-range-progress { height: 6px; border-radius: 99px; background: var(--swg-accent); }
.swg .swg-range::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin-top: -7px; border-radius: 50%; background: #fff; border: 3px solid var(--swg-accent); }
.swg .swg-range::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #fff; border: 3px solid var(--swg-accent); }
.swg .swg-select { min-height: 40px; padding: 0 34px 0 12px; border-radius: var(--swg-r-s); border: 1px solid var(--swg-line); color: var(--swg-fg);
  background: var(--swg-fill) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23c3cfe2' stroke-width='2'/%3E%3C/svg%3E") no-repeat right 12px center / 12px 8px;
  appearance: none; -webkit-appearance: none; font: 600 14px var(--swg-font); }
.swg .swg-select option { background: #121b2c; color: var(--swg-fg); }
.swg .swg-check { width: 20px; height: 20px; accent-color: var(--swg-accent); }
.swg .swg-field { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid rgba(255, 255, 255, .07); }

/* ---------- tooltip, loading, small parts ---------- */
.swg [data-swg-tip] { position: relative; }
.swg [data-swg-tip]:hover::after, .swg [data-swg-tip]:focus-visible::after { content: attr(data-swg-tip); position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%);
  padding: 6px 10px; border-radius: var(--swg-r-s); background: rgba(8, 12, 22, .95); border: 1px solid var(--swg-line); color: var(--swg-fg);
  font: 600 12px/1.3 var(--swg-font); white-space: nowrap; pointer-events: none; z-index: 80; }
.swg .swg-spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid rgba(255, 255, 255, .16); border-top-color: var(--swg-accent); animation: swg-spin .8s linear infinite; }
@keyframes swg-spin { to { transform: rotate(360deg); } }
.swg .swg-loading { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 14px; background: var(--swg-bg); color: var(--swg-fg-2); font: 600 14px var(--swg-font); z-index: 50; }
.swg .swg-badge { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: var(--swg-r-xs); background: var(--swg-accent); color: var(--swg-accent-ink); font: 800 12px/1 var(--swg-font); letter-spacing: .08em; text-transform: uppercase; }
.swg .swg-kbd { display: inline-grid; place-items: center; min-width: 24px; height: 24px; padding: 0 6px; border-radius: var(--swg-r-xs); border: 1px solid var(--swg-line-2); border-bottom-width: 2px; font: 700 12px var(--swg-font); }

/* ---------- result head (end of a match) ---------- */
.swg .swg-result { display: grid; gap: 6px; justify-items: center; text-align: center; }
.swg .swg-result .swg-title { font-size: clamp(40px, 7vw, 72px); }
.swg .swg-result .swg-why { margin: 0; font: 650 16px/1.35 var(--swg-font); color: var(--swg-fg); }

/* ---------- connection line (online) ---------- */
.swg .swg-netline { position: absolute; left: 50%; top: 18%; transform: translateX(-50%); z-index: 40; max-width: min(620px, calc(100% - 24px));
  padding: 12px 18px; border-radius: var(--swg-r-m); background: rgba(8, 12, 22, .88); border: 1px solid var(--swg-warn); color: var(--swg-fg);
  font: 700 15px/1.35 var(--swg-font); text-align: center; box-shadow: var(--swg-shadow-2); pointer-events: none; }
.swg .swg-netline small { display: block; margin-top: 4px; font-weight: 600; color: var(--swg-fg-2); }
`;

// A game takes the shared look: the root gets the class `swg` and its accent colours. Returns an
// object with release() for unmount; the style element stays while any game uses it.
export function useTheme(root, { accent, accentInk, vars = {} } = {}) {
  const doc = root?.ownerDocument || globalThis.document;
  if (doc && !doc.getElementById(STYLE_ID)) {
    const st = doc.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    doc.head.appendChild(st);
  }
  users++;
  root.classList.add('swg');
  const set = { ...(accent ? { '--swg-accent': accent } : {}), ...(accentInk ? { '--swg-accent-ink': accentInk } : {}), ...vars };
  for (const [k, v] of Object.entries(set)) root.style.setProperty(k, v);
  let done = false;
  return {
    release() {
      if (done) return;
      done = true;
      root.classList.remove('swg');
      for (const k of Object.keys(set)) root.style.removeProperty(k);
      users = Math.max(0, users - 1);
      if (!users) doc?.getElementById(STYLE_ID)?.remove();
    },
  };
}

const el = (doc, tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// A dialog over the game (inside `root`, which must be positioned). actions: [{ label, primary,
// danger, onClick, keep }]; a click closes it unless `keep` is set. Esc and a click beside it close it
// when `dismiss` is true. Returns { close, el }.
export function dialog(root, { title, text = '', actions = [{ label: 'OK', primary: true }], dismiss = true, label } = {}) {
  const doc = root.ownerDocument;
  const prev = doc.activeElement;
  const back = el(doc, 'div', 'swg-backdrop');
  const box = el(doc, 'div', 'swg-dialog swg-card');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', label || title || '');
  if (title) box.append(el(doc, 'h2', null, title));
  if (text) box.append(el(doc, 'p', null, text));
  const row = el(doc, 'div', 'swg-actions');
  const close = () => { back.remove(); doc.removeEventListener('keydown', onKey, true); prev?.focus?.({ preventScroll: true }); };
  for (const a of actions) {
    const b = el(doc, 'button', `swg-btn${a.primary ? ' is-primary' : ''}${a.danger ? ' is-danger' : ''}`, a.label);
    b.type = 'button';
    b.addEventListener('click', () => { if (!a.keep) close(); a.onClick?.(); });
    row.append(b);
  }
  box.append(row);
  back.append(box);
  const onKey = (e) => { if (e.key === 'Escape' && dismiss) { e.stopPropagation(); close(); } };
  doc.addEventListener('keydown', onKey, true);
  if (dismiss) back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  root.append(back);
  (row.querySelector('.is-primary') || row.querySelector('button'))?.focus({ preventScroll: true });
  return { close, el: box };
}

// A short message at the top of the game. tone: '' | 'good' | 'bad' | 'accent'
export function toast(root, text, { tone = '', ms = 3200 } = {}) {
  const doc = root.ownerDocument;
  let stack = root.querySelector(':scope > .swg-toasts');
  if (!stack) { stack = el(doc, 'div', 'swg-toasts'); stack.setAttribute('role', 'status'); stack.setAttribute('aria-live', 'polite'); root.append(stack); }
  const t = el(doc, 'div', `swg-toast${tone ? ` is-${tone}` : ''}`, text);
  stack.append(t);
  while (stack.children.length > 3) stack.firstChild.remove();
  setTimeout(() => t.remove(), ms);
  return t;
}
