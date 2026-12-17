// Formatting helpers, icons and the stylesheet of Aircraft Assembly. All classes start with
// "aa-" and live inside the game container, so nothing leaks into the site or other games.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
export const fmtCr = (v) => `${fmt(Math.round(v))} Cr`;
export const fmtKg = (v) => (v >= 10000 ? `${fmt(v / 1000, 1)} t` : `${fmt(Math.round(v))} kg`);
export const fmtSpeed = (ms) => `${fmt(Math.round(ms * 3.6))} km/h`;
export const fmtDist = (m) => (m >= 1000 ? `${fmt(m / 1000, m >= 10000 ? 0 : 1)} km` : `${fmt(Math.round(m / 10) * 10)} m`);
export function fmtDur(s) {
  if (!Number.isFinite(s)) return '–';
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : m ? `${m} min ${String(x).padStart(2, '0')} s` : `${x} s`;
}
export const fmtClock = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), x = Math.floor(s % 60); return `${m}:${String(x).padStart(2, '0')}`; };

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${extra}>${d}</svg>`;
export const ICON = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
  mirror: svg('<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 7L4 12l5 5V7zM15 7l5 5-5 5V7z"/>'),
  cube: svg('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'),
  save: svg('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'),
  plane: svg('<path d="M21 15l-8-4V5.5a1.5 1.5 0 0 0-3 0V11l-8 4v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-3.5l8 2.5z"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  blueprint: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15l3-6 3 4 2-2 2 4"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  move: svg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  rotate: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  map: svg('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'),
  flag: svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  research: svg('<path d="M9 3h6M10 3v6L5 19a1 1 0 0 0 1 2h12a1 1 0 0 0 1-2l-5-10V3"/><path d="M7.5 15h9"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'),
  hangar: svg('<path d="M3 20V10l9-6 9 6v10"/><path d="M7 20v-6h10v6"/>'),
  coin: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/>'),
  wrench: svg('<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z"/>'),
  fuel: svg('<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M14 9h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3"/><path d="M7 7h4v4H7z"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>'),
  play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  wind: svg('<path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>'),
  cloud: svg('<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z"/>'),
  star: svg('<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  key: svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'),
  export: svg('<path d="M12 3v12M7 8l5-5 5 5M5 15v5h14v-5"/>'),
  import: svg('<path d="M12 15V3M7 10l5 5 5-5M5 15v5h14v-5"/>'),
};

export const css = `
.aa { position: absolute; inset: 0; overflow: hidden; container: aa / size; isolation: isolate; background: #0d1420; color: #eef3fb; touch-action: none; -webkit-tap-highlight-color: transparent;
  --g1: rgba(11, 18, 30, 0.84); --g2: rgba(19, 30, 48, 0.94); --ln: rgba(255,255,255,0.12); --ln2: rgba(255,255,255,0.22);
  --dim: #a3b4cd; --dim2: #7084a3; --acc: #ffd23a; --acc2: #ffe07a; --ink: #201800; --sky: #4cc3ff; --good: #3fd18b; --bad: #ff6a5a; --warn: #ffb547;
  --disp: 'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif; --cond: 'Barlow Condensed', 'Arial Narrow', sans-serif; --body: 'Archivo', 'Segoe UI', system-ui, sans-serif;
  font: 14px/1.4 var(--body); text-align: left; user-select: none; -webkit-user-select: none; }
.aa [hidden] { display: none !important; }
.aa canvas.aa-gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; touch-action: none; }
.aa canvas.aa-hud { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.aa button { font: inherit; color: inherit; cursor: pointer; }
.aa button:disabled { cursor: default; opacity: 0.45; }
.aa :focus-visible { outline: 3px solid var(--acc); outline-offset: 2px; }
.aa input, .aa select { font: inherit; }
.aa kbd { display: inline-block; min-width: 1.4em; padding: 0 5px; border-radius: 4px; border: 1px solid var(--ln2); border-bottom-width: 2px; font: 700 11px/1.6 var(--body); text-align: center; background: rgba(255,255,255,0.06); color: #fff; }
.aa .good { color: var(--good); } .aa .bad { color: var(--bad); } .aa .warn { color: var(--warn); } .aa .dim { color: var(--dim); }
.aa .aa-panel { background: var(--g1); border: 1px solid var(--ln); border-radius: var(--swg-r-l, 18px); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 10px 30px rgba(0,0,0,0.28); }
.aa svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.aa .aa-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 34px; padding: 0 12px; border-radius: var(--swg-r-s, 10px); border: 1px solid var(--ln); background: rgba(255,255,255,0.06); font-weight: 650; font-size: 13px; white-space: nowrap; transition: background-color .12s, border-color .12s; }
.aa .aa-btn:hover:not(:disabled) { background: rgba(255,255,255,0.13); border-color: var(--ln2); }
.aa .aa-btn.pri { background: var(--acc); color: var(--ink); border-color: transparent; }
.aa .aa-btn.pri:hover:not(:disabled) { background: var(--acc2); }
.aa .aa-btn.on { background: rgba(76,195,255,0.2); border-color: rgba(76,195,255,0.6); color: #cdeeff; }
.aa .aa-btn.warnb { border-color: rgba(255,106,90,0.5); background: rgba(255,106,90,0.14); }
.aa .aa-btn.big { min-height: 44px; font-size: 15px; padding: 0 18px; }
.aa .aa-ib { width: 34px; height: 34px; display: inline-grid; place-items: center; border-radius: 9px; border: 1px solid var(--ln); background: rgba(255,255,255,0.05); font-weight: 800; font-size: 13px; padding: 0; }
.aa .aa-ib:hover:not(:disabled) { background: rgba(255,255,255,0.13); }
.aa .aa-ib.on { background: rgba(76,195,255,0.22); border-color: rgba(76,195,255,0.65); color: #cdeeff; }
.aa .aa-sep { width: 1px; align-self: stretch; background: var(--ln); margin: 0 3px; }
.aa .aa-eyebrow { font: 700 10.5px/1 var(--body); letter-spacing: 0.15em; text-transform: uppercase; color: var(--dim2); }
.aa .aa-bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,0.1); overflow: hidden; }
.aa .aa-bar i { display: block; height: 100%; background: var(--acc); border-radius: 3px; }
.aa .aa-kv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; margin: 0; font-size: 12.5px; }
.aa .aa-kv dt { color: var(--dim); }
.aa .aa-kv dd { margin: 0; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }

/* loading */
.aa .aa-loading { position: absolute; inset: 0; display: grid; place-items: center; background: #0d1420; z-index: 50; }
.aa .aa-loading div { display: grid; gap: 12px; justify-items: center; width: min(320px, 80%); }
.aa .aa-loading .aa-bar { width: 100%; }

/* toasts and confirm */
.aa .aa-toasts { position: absolute; left: 50%; top: 12px; transform: translateX(-50%); display: grid; gap: 6px; justify-items: center; z-index: 40; pointer-events: none; width: min(560px, calc(100% - 20px)); }
.aa .aa-toast { padding: 9px 14px; border-radius: 10px; background: var(--g2); border: 1px solid var(--ln); font-weight: 600; font-size: 13px; box-shadow: 0 10px 24px rgba(0,0,0,0.3); animation: aain .2s ease; }
.aa .aa-toast.good { border-color: rgba(63,209,139,0.6); } .aa .aa-toast.bad { border-color: rgba(255,106,90,0.65); } .aa .aa-toast.gold { border-color: rgba(255,210,58,0.75); background: rgba(48,38,8,0.94); }
.aa .aa-toast.out { opacity: 0; transition: opacity .4s; }
@keyframes aain { from { opacity: 0; transform: translateY(-6px); } }
.aa .aa-modal { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; background: rgba(5, 9, 15, 0.55); padding: 16px; }
.aa .aa-dialog { width: min(440px, 100%); padding: 18px; display: grid; gap: 12px; }
.aa .aa-dialog h3 { margin: 0; font: 800 26px/1 var(--disp); text-transform: uppercase; }
.aa .aa-dialog p { margin: 0; color: var(--dim); }
.aa .aa-dialog .row { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }

/* ---------- title ---------- */
.aa .aa-title { position: absolute; inset: 0; z-index: 20; display: grid; align-items: center; padding: clamp(16px, 4cqw, 48px); background: linear-gradient(90deg, rgba(7,12,20,0.92) 0%, rgba(7,12,20,0.6) 45%, rgba(7,12,20,0) 75%); }
.aa .aa-tcard { width: min(440px, 100%); display: grid; gap: 14px; }
.aa .aa-logo { margin: 0; font: 900 clamp(40px, 7cqw, 76px)/0.86 var(--disp); text-transform: uppercase; letter-spacing: 0.01em; }
.aa .aa-logo span { display: block; color: var(--acc); }
.aa .aa-tcard p { margin: 0; color: #d4deeb; max-width: 44ch; }
.aa .aa-menu { display: grid; gap: 8px; grid-template-columns: 1fr 1fr; }
.aa .aa-menu .aa-btn { justify-content: space-between; min-height: 48px; font-size: 14.5px; border-radius: var(--swg-r-m, 14px); }
.aa .aa-menu .aa-btn.wide { grid-column: 1 / -1; min-height: 56px; font: 900 22px/1 var(--disp); text-transform: uppercase; letter-spacing: 0.03em; }
.aa .aa-menu .aa-btn small { font: 600 11.5px var(--body); opacity: 0.75; text-transform: none; letter-spacing: 0; }
.aa .aa-tnote { font-size: 12px; color: var(--dim2); }
@container aa (max-width: 560px) { .aa .aa-menu { grid-template-columns: 1fr; } .aa .aa-title { background: rgba(7,12,20,0.75); } }

/* ---------- hub (career / sandbox base) ---------- */
.aa .aa-hub { position: absolute; inset: 0; z-index: 15; display: grid; grid-template-rows: auto minmax(0, 1fr); background: radial-gradient(ellipse at 70% 20%, rgba(30,50,80,0.4), transparent 60%), rgba(9, 14, 23, 0.93); }
.aa .aa-hub-top { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--ln); flex-wrap: wrap; }
.aa .aa-hub-top h2 { margin: 0 8px 0 0; font: 900 26px/1 var(--disp); text-transform: uppercase; }
.aa .aa-hub-top .loc { color: var(--dim); font-size: 13px; }
.aa .aa-money { display: flex; align-items: center; gap: 8px; padding: 5px 12px; border-radius: 999px; background: rgba(255,210,58,0.12); border: 1px solid rgba(255,210,58,0.35); font: 800 18px var(--cond); font-variant-numeric: tabular-nums; }
.aa .aa-money svg { color: var(--acc); width: 18px; height: 18px; }
.aa .aa-tabs { display: flex; gap: 4px; margin-left: auto; flex-wrap: wrap; }
.aa .aa-tabs button { height: 36px; padding: 0 12px; border-radius: 9px; border: 0; background: transparent; color: var(--dim); font-weight: 700; display: flex; align-items: center; gap: 7px; }
.aa .aa-tabs button:hover { color: #fff; background: rgba(255,255,255,0.07); }
.aa .aa-tabs button.on { color: #fff; background: rgba(255,255,255,0.12); }
.aa .aa-tabs .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--bad); }
.aa .aa-hub-body { overflow-y: auto; padding: 14px; scrollbar-width: thin; }
.aa .aa-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 12px; align-content: start; }
.aa .aa-card { padding: 14px; display: grid; gap: 9px; align-content: start; border-radius: var(--swg-r-m, 14px); background: rgba(255,255,255,0.04); border: 1px solid var(--ln); }
.aa .aa-card.sel { border-color: var(--acc); background: rgba(255,210,58,0.07); }
.aa .aa-card h4 { margin: 0; font: 800 19px/1.05 var(--cond); text-transform: uppercase; letter-spacing: 0.02em; display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.aa .aa-card p { margin: 0; color: var(--dim); font-size: 13px; }
.aa .aa-card .row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.aa .aa-tag { padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.08); color: var(--dim); font-size: 11.5px; font-weight: 700; }
.aa .aa-tag.acc { background: rgba(255,210,58,0.16); color: var(--acc); }
.aa .aa-tag.sky { background: rgba(76,195,255,0.16); color: var(--sky); }
.aa .aa-tag.bad { background: rgba(255,106,90,0.16); color: var(--bad); }
.aa .aa-tag.good { background: rgba(63,209,139,0.16); color: var(--good); }
.aa .aa-reward { font: 800 20px var(--cond); color: var(--acc); font-variant-numeric: tabular-nums; }
.aa .aa-sec { display: flex; align-items: baseline; gap: 12px; margin: 4px 0 10px; flex-wrap: wrap; }
.aa .aa-sec h3 { margin: 0; font: 900 24px/1 var(--disp); text-transform: uppercase; }
.aa .aa-thumb { width: 100%; aspect-ratio: 16 / 9; border-radius: 9px; background: #1a2230; object-fit: cover; }
.aa .aa-tech { display: grid; grid-template-columns: repeat(5, minmax(220px, 1fr)); gap: 12px; overflow-x: auto; padding-bottom: 6px; }
.aa .aa-tech .col, .aa .aa-card { min-width: 0; overflow-wrap: anywhere; }
.aa .aa-card .aa-btn { white-space: normal; text-align: left; line-height: 1.2; padding-block: 6px; }
.aa .aa-tech .col { display: grid; gap: 10px; align-content: start; }
.aa .aa-tech .col > b { font: 800 14px var(--cond); text-transform: uppercase; letter-spacing: 0.08em; color: var(--dim2); }
.aa .aa-tech .aa-card.done { border-color: rgba(63,209,139,0.5); }
.aa .aa-tech .aa-card.lock { opacity: 0.6; }
.aa .aa-req { font-size: 12px; color: var(--dim2); }
.aa .aa-req .ok { color: var(--good); }
.aa .aa-stat { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }

/* ---------- editor ---------- */
.aa .aa-ed { position: absolute; inset: 0; z-index: 5; pointer-events: none; }
.aa .aa-ed > * { pointer-events: auto; }
.aa .aa-ed-top { position: absolute; left: 10px; right: 10px; top: 10px; display: flex; gap: 8px; align-items: center; padding: 6px; flex-wrap: wrap; }
.aa .aa-ed-name { height: 34px; min-width: 120px; flex: 0 1 220px; border-radius: 9px; border: 1px solid var(--ln); background: rgba(0,0,0,0.25); color: #fff; padding: 0 10px; font: 800 16px var(--cond); letter-spacing: 0.02em; }
.aa .aa-ed-money { font: 800 17px var(--cond); color: var(--acc); padding: 0 6px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.aa .aa-ed-tools { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.aa .aa-ed-right { margin-left: auto; display: flex; gap: 6px; }
.aa .aa-ed-cat { position: absolute; left: 10px; top: 66px; bottom: 10px; width: 236px; display: grid; grid-template-rows: auto minmax(0, 1fr); overflow: hidden; }
.aa .aa-ed-tabs { display: flex; flex-wrap: wrap; gap: 3px; padding: 6px; border-bottom: 1px solid var(--ln); }
.aa .aa-ed-tabs button { height: 26px; padding: 0 8px; border: 0; border-radius: 7px; background: transparent; color: var(--dim); font-weight: 700; font-size: 12px; }
.aa .aa-ed-tabs button:hover { color: #fff; background: rgba(255,255,255,0.07); }
.aa .aa-ed-tabs button.on { background: var(--acc); color: var(--ink); }
.aa .aa-ed-items { overflow-y: auto; padding: 6px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; align-content: start; scrollbar-width: thin; }
.aa .aa-item { display: grid; justify-items: center; gap: 2px; padding: 6px 4px; border-radius: 10px; border: 1px solid var(--ln); background: rgba(255,255,255,0.04); text-align: center; }
.aa .aa-item:hover { background: rgba(255,255,255,0.1); border-color: var(--ln2); }
.aa .aa-item.on { border-color: var(--acc); background: rgba(255,210,58,0.14); }
.aa .aa-item img, .aa .aa-item .ph { width: 64px; height: 64px; object-fit: contain; }
.aa .aa-item .ph { border-radius: 8px; background: rgba(255,255,255,0.05); }
.aa .aa-item .n { font-size: 11.5px; font-weight: 700; line-height: 1.15; min-height: 2.3em; display: flex; align-items: center; }
.aa .aa-item .m { font-size: 10.5px; color: var(--dim); display: flex; gap: 3px; align-items: center; }
.aa .aa-item .m b { color: var(--acc); font-weight: 700; }
.aa .aa-item .m svg { width: 11px; height: 11px; }
.aa .aa-item.locked { opacity: 0.5; }
.aa .aa-item.locked img { filter: grayscale(1) brightness(0.7); }
.aa .aa-ed-stats { position: absolute; right: 10px; top: 66px; width: 286px; max-height: calc(100% - 76px); overflow-y: auto; padding: 12px; display: grid; gap: 10px; align-content: start; scrollbar-width: thin; }
.aa .aa-ed-empty { color: var(--dim); }
.aa .aa-rate { display: flex; gap: 10px; padding: 10px; border-radius: 10px; background: rgba(255,255,255,0.05); }
.aa .aa-rate > i { width: 14px; height: 14px; border-radius: 50%; flex: none; margin-top: 2px; background: var(--good); box-shadow: 0 0 12px var(--good); }
.aa .aa-rate.warn > i { background: var(--warn); box-shadow: 0 0 12px var(--warn); }
.aa .aa-rate.bad > i { background: var(--bad); box-shadow: 0 0 12px var(--bad); }
.aa .aa-rate b { display: block; font-size: 13.5px; }
.aa .aa-rate ul { margin: 6px 0 0; padding-left: 16px; display: grid; gap: 3px; font-size: 12px; }
.aa .aa-rate small { color: var(--dim); font-size: 12px; }
.aa .aa-fuel { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px; align-items: center; font-size: 12.5px; color: var(--dim); }
.aa .aa-fuel input { accent-color: var(--acc); width: 100%; }
.aa .aa-fuel span { font-weight: 700; color: #fff; min-width: 3.2em; text-align: right; }
.aa .aa-cost { font-size: 12.5px; padding: 8px 10px; border-radius: 9px; background: rgba(255,210,58,0.1); color: var(--acc2); }
.aa .aa-cost.bad { background: rgba(255,106,90,0.14); color: var(--bad); }
.aa .aa-legend { display: flex; gap: 14px; font-size: 11.5px; color: var(--dim); }
.aa .aa-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 5px; vertical-align: -1px; }
.aa .aa-legend i.cg { background: conic-gradient(#ffd23a 0 25%, #111 0 50%, #ffd23a 0 75%, #111 0); }
.aa .aa-legend i.np { border: 3px solid #4cc3ff; box-sizing: border-box; }
.aa .aa-ed-sel, .aa .aa-ed-place { position: absolute; left: 50%; bottom: 46px; transform: translateX(-50%); width: min(620px, calc(100% - 610px)); min-width: 280px; padding: 10px; display: grid; gap: 8px; }
.aa .aa-ed-place { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; justify-content: center; }
.aa .aa-ed-place .t { font: 800 15px var(--cond); text-transform: uppercase; margin-right: 6px; }
.aa .aa-ed-sel .hd { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.aa .aa-ed-sel .hd b { font: 800 17px var(--cond); text-transform: uppercase; }
.aa .aa-ed-sel .hd span { font-size: 12px; }
.aa .aa-ed-sel .row { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; }
.aa .aa-ed-sel .row .aa-btn { min-height: 30px; padding: 0 9px; font-size: 12px; }
.aa .aa-ed-sel .nudge .aa-ib { width: 30px; height: 28px; }
.aa .aa-ed-sel .pal .sw { width: 24px; height: 24px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.25); background: var(--c); padding: 0; }
.aa .aa-ed-sel .pal .sw.on { border-color: #fff; box-shadow: 0 0 0 2px var(--acc); }
.aa .aa-ed-sel .pal .custom { position: relative; overflow: hidden; background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); display: inline-block; }
.aa .aa-ed-sel .pal .custom input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.aa .aa-ed-hint { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); padding: 7px 14px; border-radius: 10px; background: rgba(9,14,23,0.86); font-size: 12.5px; max-width: calc(100% - 610px); min-width: 260px; text-align: center; pointer-events: none !important; }
.aa .aa-tip { position: absolute; z-index: 12; width: 270px; padding: 10px 12px; border-radius: 10px; background: rgba(9,14,23,0.96); border: 1px solid var(--ln); font-size: 12.5px; pointer-events: none !important; box-shadow: 0 10px 24px rgba(0,0,0,0.4); }
.aa .aa-tip p { margin: 4px 0 6px; color: var(--dim); }
.aa .aa-tip dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; margin: 0; }
.aa .aa-tip dt { color: var(--dim2); } .aa .aa-tip dd { margin: 0; font-weight: 700; }
@container aa (max-width: 1100px) { .aa .aa-ed-sel, .aa .aa-ed-place { width: min(560px, calc(100% - 20px)); bottom: 52px; } .aa .aa-ed-hint { max-width: calc(100% - 20px); } .aa .aa-ed-stats { width: 240px; } }
@container aa (max-width: 860px) { .aa .aa-ed-stats { top: auto; bottom: 10px; max-height: 38%; width: 220px; } .aa .aa-ed-cat { width: 186px; } .aa .aa-ed-items { grid-template-columns: 1fr; } .aa .aa-ed-sel, .aa .aa-ed-place { left: 206px; right: 240px; transform: none; width: auto; min-width: 0; bottom: 48px; } .aa .aa-ed-hint { left: 206px; right: 240px; transform: none; min-width: 0; } }

/* ---------- flight ---------- */
.aa .aa-fl { position: absolute; inset: 0; z-index: 5; pointer-events: none; }
.aa .aa-fl > * { pointer-events: auto; }
.aa .aa-mission { position: absolute; left: 12px; top: 12px; width: 290px; padding: 10px 12px; display: grid; gap: 6px; }
.aa .aa-mission b { font: 800 16px var(--cond); text-transform: uppercase; letter-spacing: 0.02em; }
.aa .aa-mission .obj { font-size: 12.5px; color: #d4deeb; }
.aa .aa-mission .meta { display: flex; gap: 10px; font-size: 12px; color: var(--dim); font-variant-numeric: tabular-nums; flex-wrap: wrap; }
.aa .aa-mission .meta b { color: #fff; font: 700 12.5px var(--body); text-transform: none; }
.aa .aa-fl-btns { position: absolute; right: 12px; top: 12px; display: flex; gap: 6px; }
.aa .aa-alert { position: absolute; left: 50%; top: 22%; transform: translateX(-50%); padding: 6px 14px; border-radius: 8px; font: 800 18px var(--cond); letter-spacing: 0.08em; text-transform: uppercase; background: rgba(255,60,40,0.85); color: #fff; animation: aablink 0.6s steps(2) infinite; pointer-events: none !important; }
.aa .aa-alert.amber { background: rgba(255,170,30,0.88); color: #201800; }
@keyframes aablink { 50% { opacity: 0.45; } }
.aa .aa-banner { position: absolute; left: 50%; top: 30%; transform: translate(-50%, -50%); text-align: center; pointer-events: none !important; text-shadow: 0 2px 16px rgba(0,0,0,0.6); }
.aa .aa-banner b { display: block; font: 900 clamp(34px, 6cqw, 64px)/0.9 var(--disp); text-transform: uppercase; }
.aa .aa-banner span { font-weight: 650; font-size: 15px; }
.aa .aa-touch { position: absolute; inset: 0; pointer-events: none !important; }
.aa .aa-touch > * { pointer-events: auto; position: absolute; }
.aa .aa-tstick { left: 18px; bottom: 18px; width: 150px; height: 150px; border-radius: 50%; background: rgba(255,255,255,0.07); border: 1px solid var(--ln2); }
.aa .aa-tstick i { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px; border-radius: 50%; background: rgba(255,255,255,0.22); }
.aa .aa-tthr { right: 18px; bottom: 18px; width: 64px; height: 190px; border-radius: 14px; background: rgba(255,255,255,0.07); border: 1px solid var(--ln2); }
.aa .aa-tthr i { position: absolute; left: 6px; right: 6px; bottom: 6px; border-radius: 9px; background: rgba(255,210,58,0.55); }
.aa .aa-tbtns { right: 92px; bottom: 18px; display: grid; gap: 6px; }
.aa .aa-tbtns button { width: 64px; height: 44px; border-radius: 10px; border: 1px solid var(--ln2); background: rgba(9,14,23,0.6); font-weight: 800; font-size: 12px; }

/* overlays: pause, result, map, airport */
.aa .aa-over { position: absolute; inset: 0; z-index: 25; display: grid; place-items: center; background: rgba(5, 9, 15, 0.62); padding: 14px; }
.aa .aa-box { width: min(560px, 100%); max-height: 100%; overflow-y: auto; padding: 18px; display: grid; gap: 12px; scrollbar-width: thin; }
.aa .aa-box h3 { margin: 0; font: 900 32px/0.95 var(--disp); text-transform: uppercase; }
.aa .aa-box .aa-btn { justify-content: flex-start; }
.aa .aa-box .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.aa .aa-result { display: grid; gap: 4px; padding: 10px 12px; border-radius: 10px; background: rgba(255,255,255,0.05); font-variant-numeric: tabular-nums; }
.aa .aa-result div { display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px; }
.aa .aa-result .tot { border-top: 1px solid var(--ln); padding-top: 6px; margin-top: 4px; font-weight: 800; font-size: 16px; }
.aa .aa-mapw { position: absolute; inset: 0; z-index: 24; background: rgba(5,9,15,0.82); display: grid; grid-template-rows: auto minmax(0, 1fr); }
.aa .aa-mapw .hd { display: flex; align-items: center; gap: 10px; padding: 10px 14px; flex-wrap: wrap; }
.aa .aa-mapw .hd h3 { margin: 0; font: 900 26px/1 var(--disp); text-transform: uppercase; }
.aa .aa-mapw canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
.aa .aa-set { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 14px; align-items: center; font-size: 13.5px; }
.aa .aa-set select, .aa .aa-set input[type="range"] { width: 180px; }
.aa .aa-set select { height: 32px; border-radius: 8px; border: 1px solid var(--ln); background: #1a2638; color: #fff; padding: 0 8px; }
.aa .aa-set input[type="range"] { accent-color: var(--acc); }
.aa .aa-keys { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 6px 10px; align-items: center; font-size: 13px; }
.aa .aa-keys button { min-width: 90px; height: 30px; border-radius: 7px; border: 1px solid var(--ln); background: rgba(255,255,255,0.06); font-weight: 700; font-size: 12px; }
.aa .aa-keys button.wait { border-color: var(--acc); color: var(--acc); }

/* quest radio */
.aa .aa-radio { position: absolute; left: 12px; top: 168px; width: 290px; padding: 10px 12px; z-index: 6; display: grid; gap: 2px; border-color: rgba(255,210,58,0.5); animation: aain .25s ease; }
.aa .aa-radio b { font: 800 15px var(--cond); text-transform: uppercase; color: var(--acc); }
.aa .aa-radio p { margin: 0; font-size: 13px; color: #e4ebf5; }
/* tutorial */
.aa .aa-tut { position: absolute; z-index: 22; left: 50%; bottom: 96px; transform: translateX(-50%); width: min(520px, calc(100% - 24px)); padding: 12px 14px; display: grid; gap: 8px; border-color: rgba(255,210,58,0.55); }
.aa .aa-tut.top { bottom: auto; top: 64px; }
.aa .aa-tut.side { left: auto; right: 16px; bottom: 16px; transform: none; width: min(420px, calc(100% - 32px)); }
.aa .aa-tut.ed { bottom: auto; top: 64px; }
.aa .aa-tut .hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.aa .aa-tut b { font: 800 16px var(--cond); text-transform: uppercase; color: var(--acc); }
.aa .aa-tut p { margin: 0; font-size: 13.5px; color: #e4ebf5; }
.aa .aa-tut .row { display: flex; gap: 6px; justify-content: flex-end; align-items: center; }
.aa .aa-tut .step { font-size: 11.5px; color: var(--dim2); margin-right: auto; }
.aa .aa-hl { outline: 3px solid var(--acc) !important; outline-offset: 2px; animation: aapulse 1.2s ease-in-out infinite; }
@keyframes aapulse { 50% { outline-color: rgba(255,210,58,0.3); } }
@media (prefers-reduced-motion: reduce) { .aa *, .aa *::before { animation: none !important; transition: none !important; } }
`;
