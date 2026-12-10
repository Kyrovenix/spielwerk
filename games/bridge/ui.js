// Formatting, icons and the stylesheet of Bridge Engineer. All classes start with "be-" and live
// inside the game container, so nothing leaks into the site or the other games.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
export const fmtFr = (v) => (Number.isFinite(v) ? `Fr. ${fmt(Math.round(v))}` : '∞');
export const fmtKN = (n) => `${fmt(Math.round(n / 1000))} kN`;
export const fmtT = (kg) => (kg >= 1000 ? `${fmt(kg / 1000, kg < 10000 ? 1 : 0)} t` : `${fmt(Math.round(kg))} kg`);
export const pct = (u) => `${Math.round(u * 100)} %`;

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${extra}>${d}</svg>`;
export const ICON = {
  m_single: svg('<path d="M5 17L19 7"/><circle cx="5" cy="17" r="2"/><circle cx="19" cy="7" r="2"/>'),
  m_chain: svg('<path d="M3 16h18"/><circle cx="3.5" cy="16" r="1.6"/><circle cx="9" cy="16" r="1.6"/><circle cx="15" cy="16" r="1.6"/><circle cx="20.5" cy="16" r="1.6"/>'),
  m_truss: svg('<path d="M3 18h18M3 18l3-9 3 9 3-9 3 9 3-9 3 9M6 9h12"/>'),
  m_trussDown: svg('<path d="M3 6h18M3 6l3 9 3-9 3 9 3-9 3 9 3-9M6 15h12"/>'),
  m_sym: svg('<path d="M12 3v18" stroke-dasharray="2 2.5"/><path d="M9 7L3 17h6zM15 7l6 10h-6z"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
  grid: svg('<path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16"/>'),
  fit: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  pause: svg('<path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  build: svg('<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z"/>'),
  restart: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  star: svg('<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'),
  cam: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  eye: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  side: svg('<path d="M3 16h18M5 16l3-6 4 6 4-6 3 6"/>'),
  car: svg('<path d="M3 15v-3l2-5h14l2 5v3H3z"/><circle cx="7.5" cy="16" r="2"/><circle cx="16.5" cy="16" r="2"/>'),
  stress: svg('<path d="M3 17l5-7 4 4 4-6 5 9"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  mirror: svg('<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 7L4 12l5 5V7zM15 7l5 5-5 5V7z"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  move: svg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
  select: svg('<path d="M4 4h4M4 4v4M20 4h-4M20 4v4M4 20h4M4 20v-4M20 20h-4M20 20v-4" /><path d="M9 9h6v6H9z" stroke-dasharray="2 2"/>'),
  erase: svg('<path d="M4 16l9-10 7 7-7 7H8z"/><path d="M9 11l6 6"/>'),
  joint: svg('<circle cx="12" cy="12" r="3"/><path d="M12 9V3M12 15v6M9.4 13.5L4 17M14.6 13.5L20 17"/>'),
  save: svg('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'),
  folder: svg('<path d="M3 7h6l2 2h10v10H3z"/>'),
  sound: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
  book: svg('<path d="M4 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z"/>'),
  flag: svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  ship: svg('<path d="M3 16l2 4h14l2-4H3zM12 3v13M12 4l6 9h-6"/>'),
  sandbox: svg('<path d="M3 20h18M5 20l3-8h8l3 8M9 12V8h6v4"/>'),
  hyd: svg('<path d="M4 18L14 8M10 14l10-10" /><circle cx="4" cy="18" r="2"/><circle cx="20" cy="4" r="2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
};

// a small coloured sample of a material for buttons
export function matSwatch(m) {
  if (m.road) return `<i class="be-sw" style="background:${m.color};box-shadow:inset 0 -3px 0 ${m.edge}"></i>`;
  if (m.hydraulic) return `<i class="be-sw" style="background:linear-gradient(90deg,${m.color} 55%,${m.rod} 55%)"></i>`;
  if (m.cable) return `<i class="be-sw be-sw-c" style="--c:${m.color}"></i>`;
  return `<i class="be-sw" style="background:${m.color}"></i>`;
}

export const css = `
.be { position: absolute; inset: 0; overflow: hidden; container: be / size; isolation: isolate; background: #0d1420; color: #eef3fb; touch-action: none; -webkit-tap-highlight-color: transparent;
  --g1: rgba(11, 18, 30, 0.86); --g2: rgba(19, 30, 48, 0.95); --ln: rgba(255,255,255,0.12); --ln2: rgba(255,255,255,0.24);
  --dim: #a3b4cd; --dim2: #7084a3; --acc: #ffd23a; --acc2: #ffe07a; --ink: #201800; --good: #3fd18b; --bad: #ff6a5a; --warn: #ffb547; --blue: #50beff;
  --disp: 'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif; --cond: 'Barlow Condensed', 'Arial Narrow', sans-serif; --body: 'Archivo', 'Segoe UI', system-ui, sans-serif;
  font: 14px/1.4 var(--body); text-align: left; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
.be [hidden] { display: none !important; }
.be canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; touch-action: none; }
.be button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
.be button:disabled { cursor: default; opacity: 0.4; }
.be :focus-visible { outline: 3px solid var(--acc); outline-offset: 2px; }
.be input, .be select { font: inherit; }
.be svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.be .good { color: var(--good); } .be .bad { color: var(--bad); } .be .warn { color: var(--warn); } .be .dim { color: var(--dim); }
.be .num { font-variant-numeric: tabular-nums; }
.be .be-panel { background: var(--g1); border: 1px solid var(--ln); border-radius: 14px; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 10px 30px rgba(0,0,0,0.3); }
.be .be-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--ln); background: rgba(255,255,255,0.07); font-weight: 650; font-size: 14px; white-space: nowrap; transition: background-color .12s, border-color .12s, transform .08s; }
.be .be-btn:hover:not(:disabled) { background: rgba(255,255,255,0.14); border-color: var(--ln2); }
.be .be-btn:active:not(:disabled) { transform: scale(0.97); }
.be .be-btn.pri { background: var(--acc); color: var(--ink); border-color: transparent; }
.be .be-btn.pri:hover:not(:disabled) { background: var(--acc2); }
.be .be-btn.on { background: rgba(80,190,255,0.22); border-color: rgba(80,190,255,0.7); color: #d6f0ff; }
.be .be-btn.big { min-height: 52px; font-size: 17px; padding: 0 22px; border-radius: 12px; }
.be .be-btn.danger { border-color: rgba(255,106,90,0.55); background: rgba(255,106,90,0.15); }
.be .be-ib { width: 44px; height: 44px; display: inline-grid; place-items: center; border-radius: 11px; border: 1px solid var(--ln); background: rgba(255,255,255,0.06); padding: 0; flex: none; }
.be .be-ib:hover:not(:disabled) { background: rgba(255,255,255,0.14); }
.be .be-ib.on { background: rgba(80,190,255,0.22); border-color: rgba(80,190,255,0.7); }
.be .be-ib svg { width: 20px; height: 20px; }
.be .be-disp { font-family: var(--disp); font-weight: 900; text-transform: uppercase; letter-spacing: 0.01em; line-height: 0.95; }
.be .be-eyebrow { font: 700 11px/1 var(--body); letter-spacing: 0.14em; text-transform: uppercase; color: var(--dim2); }
.be .be-sw { display: inline-block; width: 22px; height: 10px; border-radius: 3px; flex: none; box-shadow: inset 0 0 0 1px rgba(0,0,0,0.35); }
.be .be-sw-c { background: none; box-shadow: none; position: relative; }
.be .be-sw-c::after { content: ""; position: absolute; left: 0; right: 0; top: 4px; height: 2px; background: var(--c); border-radius: 2px; box-shadow: 0 0 0 1px rgba(255,255,255,0.25); }

/* ---------- screens ---------- */
.be .be-screen { position: absolute; inset: 0; display: grid; overflow: auto; overscroll-behavior: contain; touch-action: pan-y; }
.be .be-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(8,12,20,0.1), rgba(8,12,20,0.55) 60%, rgba(8,12,20,0.85)); pointer-events: none; }
.be .be-title { align-content: safe end; padding: max(18px, 3cqh) max(18px, 4cqw); gap: 14px; }
.be .be-logo { font-size: clamp(36px, min(9cqw, 15cqh), 104px); line-height: 0.86; text-shadow: 0 3px 24px rgba(0,0,0,0.45); }
.be .be-logo span { color: var(--acc); display: block; }
.be .be-title-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.be .be-title p { margin: 0; max-width: 58ch; color: #dbe5f2; text-shadow: 0 1px 8px rgba(0,0,0,0.5); }
.be .be-prog { display: inline-flex; gap: 14px; align-items: center; padding: 8px 14px; border-radius: 999px; background: rgba(8,12,20,0.6); border: 1px solid var(--ln); font-weight: 650; }
.be .be-prog b { color: var(--acc); }

.be .be-levels { align-content: start; padding: 16px max(16px, 3cqw) 24px; gap: 14px; background: radial-gradient(120% 90% at 50% 0%, #1b2a44 0%, #0d1420 70%); }
.be .be-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.be .be-head h2 { margin: 0; font-size: clamp(28px, 4.4cqw, 42px); margin-right: auto; }
.be .be-chaps { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.be .be-chap { text-align: left; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--ln); background: rgba(255,255,255,0.04); display: grid; gap: 3px; min-height: 64px; }
.be .be-chap[aria-pressed="true"] { border-color: var(--acc); background: rgba(255,210,58,0.1); }
.be .be-chap b { font: 900 18px/1 var(--disp); text-transform: uppercase; }
.be .be-chap span { font-size: 12px; color: var(--dim); }
.be .be-chap-desc { color: var(--dim); margin: 0; }
.be .be-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
.be .be-lv { position: relative; text-align: left; padding: 12px; border-radius: 14px; border: 1px solid var(--ln); background: var(--g2); display: grid; gap: 6px; min-height: 112px; overflow: hidden; }
.be .be-lv:hover:not(:disabled) { border-color: var(--ln2); }
.be .be-lv .be-n { font: 900 13px/1 var(--body); color: var(--dim2); letter-spacing: 0.08em; }
.be .be-lv b { font: 900 21px/1 var(--disp); text-transform: uppercase; }
.be .be-lv small { color: var(--dim); font-size: 12px; }
.be .be-lv .be-stars { margin-top: auto; }
.be .be-lv.locked { opacity: 0.55; }
.be .be-lv.locked::after { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(135deg, rgba(255,255,255,0.03) 0 8px, transparent 8px 16px); }
.be .be-thumb { position: absolute; right: -6px; top: -6px; width: 96px; height: 56px; opacity: 0.32; }
.be .be-stars { display: flex; gap: 3px; }
.be .be-stars svg { width: 18px; height: 18px; color: rgba(255,255,255,0.22); fill: rgba(255,255,255,0.08); }
.be .be-stars svg.on { color: var(--acc); fill: var(--acc); }

/* ---------- build mode ---------- */
.be .be-top { position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center; gap: 8px; padding: 8px; pointer-events: none; z-index: 5; }
.be .be-top > * { pointer-events: auto; }
.be .be-lvname { display: grid; gap: 1px; min-width: 0; padding: 4px 12px; border-radius: 12px; }
.be .be-lvname b { font: 900 19px/1 var(--disp); text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.be .be-lvname span { font-size: 11px; color: var(--dim); }
.be .be-budget { display: grid; gap: 4px; padding: 6px 12px; border-radius: 12px; min-width: 150px; }
.be .be-budget .be-row { display: flex; justify-content: space-between; gap: 10px; font-weight: 700; font-variant-numeric: tabular-nums; font-size: 13px; }
.be .be-meter { height: 6px; border-radius: 4px; background: rgba(255,255,255,0.12); overflow: hidden; }
.be .be-meter i { display: block; height: 100%; background: var(--good); border-radius: 4px; transition: width .2s, background-color .2s; }
.be .be-meter.over i { background: var(--bad); }
.be .be-meter.near i { background: var(--warn); }
.be .be-spacer { flex: 1 1 auto; }
.be .be-group { display: flex; gap: 6px; padding: 4px; border-radius: 13px; }
.be .be-test { min-height: 44px; }

.be .be-tools { position: absolute; z-index: 4; display: flex; gap: 6px; padding: 6px; border-radius: 16px; }
.be .be-modes { position: absolute; z-index: 4; display: flex; gap: 4px; padding: 5px; border-radius: 14px; align-items: center; overflow-x: auto; scrollbar-width: none; }
.be .be-modes .be-mode { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 10px; border-radius: 10px; border: 1px solid transparent; background: transparent; color: var(--dim); font-size: 12.5px; font-weight: 700; white-space: nowrap; flex: none; }
.be .be-modes .be-mode svg { width: 20px; height: 20px; }
.be .be-modes .be-mode[aria-pressed="true"] { background: rgba(255,210,58,0.16); border-color: var(--acc); color: #fff; }
.be .be-modes .be-mode[data-sym][aria-pressed="true"] { background: rgba(80,190,255,0.18); border-color: #50beff; }
.be .be-modes .be-sep { width: 1px; align-self: stretch; margin: 4px 2px; background: var(--ln); flex: none; }
@container be (min-width: 720px) and (min-height: 470px) { .be .be-modes { left: 84px; top: 66px; max-width: calc(100cqw - 96px); } }
@container be (max-width: 719.9px), (max-height: 469.9px) { .be .be-modes { left: 8px; bottom: 82px; max-width: calc(100cqw - 16px); } .be .be-modes .be-mode { height: 34px; padding: 0 8px; } }
@container be (max-width: 460px) { .be .be-modes .be-mode span { display: none; } .be .be-modes .be-mode { padding: 0 9px; } }
.be .be-tools .be-tool { position: relative; width: 58px; min-height: 56px; display: grid; place-items: center; gap: 3px; padding: 6px 2px 5px; border-radius: 12px; border: 1px solid transparent; background: transparent; font-size: 10.5px; font-weight: 700; color: var(--dim); }
.be .be-tools .be-tool:hover:not(:disabled) { background: rgba(255,255,255,0.08); color: #fff; }
.be .be-tools .be-tool[aria-pressed="true"] { background: rgba(255,210,58,0.16); border-color: var(--acc); color: #fff; }
.be .be-tools .be-tool .be-sw { width: 30px; height: 12px; }
.be .be-tools .be-tool svg { width: 22px; height: 22px; }
.be .be-tools .be-tool .be-key { position: absolute; right: 4px; top: 3px; font-size: 9px; color: var(--dim2); }
.be .be-tools .be-tool.locked { opacity: 0.35; }
.be .be-tools hr { border: 0; border-left: 1px solid var(--ln); margin: 4px 2px; }
@container be (min-width: 720px) and (min-height: 470px) {
  .be .be-tools { left: 8px; top: 66px; bottom: auto; flex-direction: column; max-height: calc(100cqh - 76px); overflow-y: auto; }
  .be .be-tools hr { border-left: 0; border-top: 1px solid var(--ln); margin: 2px 4px; }
}
@container be (max-width: 719.9px), (max-height: 469.9px) {
  .be .be-tools { left: 8px; right: 8px; bottom: 8px; overflow-x: auto; scrollbar-width: none; justify-content: flex-start; }
  .be .be-tools .be-tool { width: 54px; flex: none; }
  .be .be-lvname span { display: none; }
}
@container be (max-width: 560px) {
  .be .be-budget { min-width: 112px; padding: 5px 9px; }
  .be .be-lvname { display: none; }
  .be .be-top .be-hide-s { display: none; }
  .be .be-test span { display: none; }
}

.be .be-info { position: absolute; z-index: 3; width: min(300px, calc(100cqw - 16px)); padding: 10px 12px; border-radius: 14px; display: grid; gap: 6px; font-size: 13px; }
@container be (min-width: 720px) and (min-height: 470px) { .be .be-info { left: 84px; bottom: 8px; max-height: calc(100cqh - 130px); overflow: auto; } }
@container be (max-width: 719.9px), (max-height: 469.9px) { .be .be-info { left: 8px; bottom: 132px; max-height: calc(100cqh - 160px); overflow: auto; } }
.be .be-info h4 { margin: 0; display: flex; align-items: center; gap: 8px; font: 900 18px/1 var(--disp); text-transform: uppercase; }
.be .be-info h4 button { margin-left: auto; width: 30px; height: 30px; border-radius: 8px; border: 0; background: transparent; color: var(--dim); display: grid; place-items: center; }
.be .be-info p { margin: 0; color: var(--dim); }
.be .be-kv { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; font-variant-numeric: tabular-nums; }
.be .be-kv span:nth-child(odd) { color: var(--dim2); }
.be .be-kv span:nth-child(even) { font-weight: 700; text-align: right; }

.be .be-selbar { position: absolute; z-index: 6; left: 50%; transform: translateX(-50%); top: 66px; display: flex; gap: 6px; align-items: center; padding: 6px; border-radius: 14px; flex-wrap: wrap; justify-content: center; max-width: calc(100cqw - 16px); }
.be .be-selbar .be-cnt { padding: 0 8px; font-weight: 700; }
.be .be-hydset { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 0 6px; }
.be .be-hydset input[type=range] { width: 130px; accent-color: var(--acc); }

.be .be-ctx { position: absolute; z-index: 20; min-width: 210px; padding: 6px; border-radius: 14px; display: grid; gap: 2px; }
.be .be-ctx button { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border-radius: 9px; border: 0; background: transparent; text-align: left; font-weight: 600; }
.be .be-ctx button:hover { background: rgba(255,255,255,0.1); }
.be .be-ctx .be-eyebrow { padding: 6px 12px 2px; }

.be .be-toasts { position: absolute; z-index: 30; left: 50%; transform: translateX(-50%); bottom: 96px; display: grid; gap: 6px; justify-items: center; pointer-events: none; width: min(560px, calc(100cqw - 24px)); }
.be .be-toast { padding: 9px 14px; border-radius: 10px; background: rgba(15,22,34,0.94); border: 1px solid var(--ln); font-weight: 600; text-align: center; box-shadow: 0 8px 24px rgba(0,0,0,0.3); animation: be-in .18s ease-out; transition: opacity .35s; }
.be .be-toast.bad { border-color: rgba(255,106,90,0.6); color: #ffd7d2; }
.be .be-toast.good { border-color: rgba(63,209,139,0.6); color: #d8ffea; }
.be .be-toast.out { opacity: 0; }
@keyframes be-in { from { transform: translateY(8px); opacity: 0; } to { transform: none; opacity: 1; } }

/* ---------- modal dialogs ---------- */
.be .be-modal { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; padding: 14px; background: rgba(5,9,15,0.55); overflow: auto; touch-action: pan-y; }
.be .be-dialog { width: min(560px, 100%); max-height: calc(100cqh - 28px); overflow: auto; padding: 18px; border-radius: 18px; display: grid; gap: 12px; align-content: start; touch-action: pan-y; }
.be .be-dialog.wide { width: min(820px, 100%); }
.be .be-dialog h3 { margin: 0; font: 900 clamp(26px, 4cqw, 36px)/1 var(--disp); text-transform: uppercase; }
.be .be-dialog p { margin: 0; color: #d4deeb; }
.be .be-dialog .be-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.be .be-dialog .be-row.end { justify-content: flex-end; }
.be .be-x { position: absolute; right: 10px; top: 10px; }
.be .be-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }
.be .be-fact { padding: 9px 11px; border-radius: 11px; background: rgba(255,255,255,0.05); border: 1px solid var(--ln); display: grid; gap: 2px; }
.be .be-fact span { font-size: 11px; color: var(--dim2); text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; }
.be .be-fact b { font-size: 16px; font-variant-numeric: tabular-nums; }
.be .be-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.be .be-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--ln); background: rgba(255,255,255,0.05); font-size: 13px; font-weight: 600; }
.be button.be-chip[aria-pressed="true"] { background: rgba(255,210,58,0.16); border-color: var(--acc); }
.be .be-hint { padding: 10px 12px; border-radius: 11px; background: rgba(80,190,255,0.1); border: 1px solid rgba(80,190,255,0.35); color: #d6efff; }
.be .be-goals { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.be .be-goals li { display: flex; gap: 10px; align-items: center; }
.be .be-goals li .be-stars { flex: none; }
.be .be-result-stars { display: flex; gap: 10px; justify-content: center; padding: 6px 0; }
.be .be-result-stars svg { width: 54px; height: 54px; color: rgba(255,255,255,0.18); fill: rgba(255,255,255,0.05); transition: transform .3s; }
.be .be-result-stars svg.on { color: var(--acc); fill: var(--acc); animation: be-pop .45s ease-out both; }
@keyframes be-pop { 0% { transform: scale(0.2) rotate(-30deg); } 70% { transform: scale(1.18); } 100% { transform: none; } }
.be .be-fail { padding: 10px 12px; border-radius: 11px; background: rgba(255,106,90,0.12); border: 1px solid rgba(255,106,90,0.45); color: #ffe0dc; display: grid; gap: 4px; }
.be table.be-tab { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; font-size: 13px; }
.be table.be-tab th, .be table.be-tab td { padding: 7px 8px; border-bottom: 1px solid var(--ln); text-align: right; white-space: nowrap; }
.be table.be-tab th:first-child, .be table.be-tab td:first-child { text-align: left; }
.be table.be-tab th { color: var(--dim2); font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
.be table.be-tab tr.locked td { opacity: 0.45; }
.be .be-set { display: grid; grid-template-columns: 1fr auto; gap: 10px 16px; align-items: center; }
.be .be-set label { font-weight: 600; }
.be .be-set small { display: block; color: var(--dim); font-weight: 400; }
.be .be-seg { display: inline-flex; gap: 3px; padding: 3px; border-radius: 10px; background: rgba(0,0,0,0.25); }
.be .be-seg button { min-height: 34px; padding: 0 10px; border-radius: 8px; border: 0; background: transparent; font-weight: 650; font-size: 13px; color: var(--dim); }
.be .be-seg button[aria-pressed="true"] { background: var(--acc); color: var(--ink); }
.be input[type=checkbox] { width: 22px; height: 22px; accent-color: var(--acc); }
.be input[type=range] { accent-color: var(--acc); }
.be input[type=text] { min-height: 42px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--ln2); background: rgba(0,0,0,0.25); color: #fff; font-size: 16px; user-select: text; -webkit-user-select: text; }
.be .be-envs { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; }
.be .be-env { text-align: left; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--ln); background: rgba(255,255,255,0.04); display: grid; gap: 3px; min-height: 66px; }
.be .be-env[aria-pressed="true"] { border-color: var(--acc); background: rgba(255,210,58,0.12); }
.be .be-env b { font: 900 17px/1 var(--disp); text-transform: uppercase; }
.be .be-env span { font-size: 12px; color: var(--dim); }
.be .be-slots { display: grid; gap: 6px; }
.be .be-slot { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 11px; background: rgba(255,255,255,0.05); border: 1px solid var(--ln); }
.be .be-slot b { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ---------- simulation ---------- */
.be .be-hud { position: absolute; inset: 0; pointer-events: none; z-index: 5; }
.be .be-hud > * { pointer-events: auto; }
.be .be-hud-top { position: absolute; left: 8px; right: 8px; top: 8px; display: flex; gap: 8px; align-items: flex-start; flex-wrap: wrap; pointer-events: none; }
.be .be-hud-top > * { pointer-events: auto; }
.be .be-stat { display: flex; align-items: center; gap: 10px; padding: 6px 12px; border-radius: 12px; font-weight: 700; font-variant-numeric: tabular-nums; min-height: 44px; flex-wrap: wrap; }
.be .be-stat .be-k { color: var(--dim2); font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; }
.be .be-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--c, #888); flex: none; }
.be .be-hud-bot { position: absolute; left: 8px; right: 8px; bottom: 8px; display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap; justify-content: space-between; pointer-events: none; }
.be .be-hud-bot > * { pointer-events: auto; }
.be .be-legend { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 12px; font-size: 12px; font-weight: 700; }
.be .be-legend i { width: 120px; height: 8px; border-radius: 4px; background: linear-gradient(90deg, rgb(61,199,97), rgb(245,214,51) 50%, rgb(255,140,38) 75%, rgb(237,41,31) 95%); }
.be .be-banner { position: absolute; left: 50%; top: 26%; transform: translate(-50%, -50%); padding: 12px 22px; border-radius: 14px; font: 900 clamp(26px, 5cqw, 46px)/1 var(--disp); text-transform: uppercase; pointer-events: none; text-align: center; animation: be-in .25s ease-out; }
.be .be-banner.bad { color: #ffb2a8; }
.be .be-banner.good { color: #b7ffd8; }
.be .be-loading { position: absolute; inset: 0; z-index: 50; display: grid; place-items: center; background: #0d1420; }
.be .be-loading div { display: grid; gap: 10px; justify-items: center; }
.be .be-spin { width: 34px; height: 34px; border-radius: 50%; border: 3px solid rgba(255,255,255,0.15); border-top-color: var(--acc); animation: be-spin 0.8s linear infinite; }
@keyframes be-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .be *, .be *::before, .be *::after { animation: none !important; transition: none !important; } }
`;
