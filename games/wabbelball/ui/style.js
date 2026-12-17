// Styles of Wabbelball. Every selector starts with .wb- inside .wb-root, so nothing reaches the
// rest of the site. Added to <head> on mount and removed on unmount.
export const CSS = `
.wb-root { --wb-ink: #f4f8ff; --wb-dim: #a9b9cf; --wb-panel: rgba(9, 20, 38, 0.78); --wb-panel2: rgba(18, 36, 62, 0.86); --wb-line: rgba(255,255,255,0.14);
  --wb-acc: #ffd23a; --wb-acc-ink: #2a1d00; --wb-acc2: #ff7a59; --wb-bad: #ff6b6b; --wb-good: #4fd88a; --wb-r: 14px; --wb-fs: 1;
  --wb-disp: var(--swg-font-display, 'Big Shoulders Display', 'Barlow Condensed', sans-serif); --wb-cond: var(--swg-font-cond, 'Barlow Condensed', Archivo, sans-serif);
  position: absolute; inset: 0; overflow: hidden; color: var(--wb-ink); font: 400 calc(15px * var(--wb-fs))/1.4 Archivo, system-ui, sans-serif;
  user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; container-type: size; container-name: wbroot; background: #0b1626; touch-action: none; }
.wb-root *, .wb-root *::before, .wb-root *::after { box-sizing: border-box; }
.wb-root.wb-fs1 { --wb-fs: 1.15; } .wb-root.wb-fs2 { --wb-fs: 1.32; }
.wb-root canvas.wb-cv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.wb-root button, .wb-root input, .wb-root select, .wb-root textarea { font: inherit; color: inherit; }
.wb-root :focus-visible { outline: 3px solid var(--wb-acc); outline-offset: 2px; }
.wb-root [hidden] { display: none !important; }
.wb-h { font-family: var(--wb-disp); font-weight: 900; text-transform: uppercase; letter-spacing: 0.02em; line-height: 0.95; margin: 0; }
.wb-dimtxt { color: var(--wb-dim); }
.wb-small { font-size: 0.86em; }

/* ---------- screens over the beach ---------- */
.wb-screen { position: absolute; inset: 0; display: flex; flex-direction: column; padding: max(14px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  background: linear-gradient(90deg, rgba(5,12,24,0.78) 0%, rgba(5,12,24,0.45) 55%, rgba(5,12,24,0.2) 100%); animation: wb-in .22s ease-out; touch-action: pan-y; }
.wb-screen.wb-solid { background: rgba(6,13,26,0.86); backdrop-filter: blur(6px); }
@keyframes wb-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.wb-top { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; flex: none; }
.wb-top .wb-h { font-size: calc(26px * var(--wb-fs)); }
.wb-body { flex: 1; overflow: auto; overscroll-behavior: contain; padding-right: 4px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.25) transparent; }
.wb-foot { flex: none; display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; padding-top: 12px; }
.wb-panel { background: var(--wb-panel); border: 1px solid var(--wb-line); border-radius: var(--wb-r); padding: 14px; backdrop-filter: blur(8px); }
.wb-panel + .wb-panel { margin-top: 12px; }
.wb-panel h3 { margin: 0 0 10px; font: 700 calc(19px * var(--wb-fs))/1.1 var(--wb-cond); text-transform: uppercase; letter-spacing: .03em; }
.wb-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 12px; align-items: start; }

/* ---------- main menu ---------- */
.wb-main { display: grid; grid-template-columns: minmax(280px, 400px) 1fr; gap: 24px; height: 100%; align-items: center; }
.wb-logo { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
.wb-logo canvas { width: 58px; height: 64px; flex: none; }
.wb-logo .wb-h { font-family: Saira, Archivo, sans-serif; text-transform: none; letter-spacing: .01em; font-size: calc(40px * var(--wb-fs)); font-weight: 900; font-stretch: 112%; text-shadow: 0 3px 0 rgba(0,0,0,.25); }
.wb-logo .wb-h b { color: var(--wb-acc2); font-weight: inherit; }
.wb-logo p { margin: 2px 0 0; color: var(--wb-dim); font-size: .9em; }
.wb-menu { display: flex; flex-direction: column; gap: 6px; max-height: 100%; overflow: auto; padding: 4px; scrollbar-width: none; }
.wb-mi { display: grid; grid-template-columns: 34px 1fr auto; align-items: center; gap: 10px; text-align: left; padding: 8px 12px; border-radius: 14px; border: 1px solid var(--wb-line); background: rgba(255,255,255,0.07); cursor: pointer; transition: background .12s, transform .12s, border-color .12s; }
.wb-mi:hover, .wb-mi:focus-visible { background: rgba(255,255,255,0.14); border-color: rgba(255,255,255,0.2); transform: translateX(3px); }
.wb-mi svg { width: 26px; height: 26px; }
.wb-mi b { display: block; font: 700 calc(19px * var(--wb-fs))/1.05 var(--wb-cond); text-transform: uppercase; letter-spacing: .02em; }
.wb-mi span { display: block; color: var(--wb-dim); font-size: .82em; }
.wb-mi.wb-hero { background: linear-gradient(90deg, var(--wb-acc), #ffbf3a); color: var(--wb-acc-ink); padding: 12px; border-color: transparent; }
.wb-mi.wb-hero span { color: rgba(42,29,0,.78); }
.wb-mi.wb-hero b { font: 900 calc(26px * var(--wb-fs))/1 var(--wb-disp); }
.wb-mi.wb-out { background: transparent; border-color: var(--wb-line); }
.wb-side { justify-self: end; align-self: end; width: min(340px, 100%); display: flex; flex-direction: column; gap: 10px; }
.wb-prof { display: grid; grid-template-columns: 64px 1fr; gap: 12px; align-items: center; }
.wb-prof canvas { width: 64px; height: 76px; }
.wb-prof strong { font: 700 calc(20px * var(--wb-fs))/1.1 var(--wb-cond); display: block; }
.wb-xp { height: 8px; border-radius: 99px; background: rgba(255,255,255,.12); overflow: hidden; margin-top: 6px; }
.wb-xp i { display: block; height: 100%; background: linear-gradient(90deg, var(--wb-acc), #ffe27a); border-radius: inherit; min-width: 4px; transition: width .6s ease; }

/* ---------- controls ---------- */
.wb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 14px; border: 1px solid var(--wb-line); background: rgba(255,255,255,0.08); cursor: pointer; font-weight: 750; white-space: nowrap; transition: background .12s, transform .08s, border-color .12s; }
.wb-btn:hover { background: rgba(255,255,255,0.17); }
.wb-btn:active { transform: scale(.97); }
.wb-btn.wb-pri { background: var(--wb-acc); color: var(--wb-acc-ink); border-color: transparent; font: 900 calc(21px * var(--wb-fs))/1 var(--wb-disp); text-transform: uppercase; letter-spacing: .03em; }
.wb-btn.wb-pri:hover { background: #3bd8ca; }
.wb-btn.wb-warn { background: rgba(255,107,107,.16); border-color: rgba(255,107,107,.5); color: #ffd0d0; }
.wb-btn.wb-icon { width: 42px; padding: 0; }
.wb-btn[disabled] { opacity: .45; cursor: not-allowed; }
.wb-btn svg { width: 20px; height: 20px; }
.wb-back { flex: none; }
.wb-field { display: grid; grid-template-columns: minmax(120px, 1fr) minmax(150px, 1.3fr); gap: 6px 14px; align-items: center; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,.07); }
.wb-field:last-child { border-bottom: 0; }
.wb-field > label, .wb-field > .wb-lbl { font-weight: 600; }
.wb-field small { grid-column: 1 / -1; color: var(--wb-dim); }
.wb-seg { display: flex; flex-wrap: wrap; gap: 4px; background: rgba(0,0,0,.22); padding: 4px; border-radius: 12px; }
.wb-seg button { flex: 1 1 auto; min-height: 34px; padding: 0 10px; border: 0; border-radius: 9px; background: transparent; cursor: pointer; font-weight: 600; color: var(--wb-dim); }
.wb-seg button[aria-pressed="true"], .wb-seg button[aria-checked="true"] { background: rgba(255,255,255,.16); color: var(--wb-ink); }
.wb-sw { position: relative; width: 50px; height: 28px; border-radius: 99px; border: 0; background: rgba(255,255,255,.18); cursor: pointer; justify-self: start; transition: background .15s; }
.wb-sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform .15s; }
.wb-sw[aria-checked="true"] { background: var(--wb-acc); }
.wb-sw[aria-checked="true"]::after { transform: translateX(22px); }
.wb-range { display: flex; align-items: center; gap: 10px; }
.wb-range input { flex: 1; accent-color: var(--wb-acc); min-height: 28px; }
.wb-range output { width: 44px; text-align: right; font-variant-numeric: tabular-nums; color: var(--wb-dim); }
.wb-input, .wb-select, .wb-area { width: 100%; min-height: 40px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--wb-line); background: rgba(0,0,0,.3); user-select: text; -webkit-user-select: text; }
.wb-select option { background: #0e1d33; color: #fff; }
.wb-area { min-height: 96px; font: 12px/1.35 ui-monospace, Consolas, monospace; word-break: break-all; resize: vertical; }
.wb-tabs { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 12px; }
.wb-tabs button { min-height: 36px; padding: 0 14px; border-radius: 99px; border: 1px solid var(--wb-line); background: transparent; cursor: pointer; font-weight: 700; color: var(--wb-dim); }
.wb-tabs button[aria-selected="true"] { background: var(--wb-ink); color: #0b1626; border-color: transparent; }
.wb-note { color: var(--wb-dim); font-size: .88em; margin: 8px 0 0; }
.wb-steps { margin: 10px 0 0; padding-left: 1.4em; display: grid; gap: 5px; }
.wb-warnbox { border: 1px solid rgba(255,181,71,.5); background: rgba(255,181,71,.12); border-radius: 10px; padding: 8px 12px; color: #ffe2b3; font-size: .9em; }
.wb-errbox { border: 1px solid rgba(255,107,107,.55); background: rgba(255,107,107,.12); border-radius: 10px; padding: 8px 12px; color: #ffd6d6; font-size: .9em; }

/* ---------- tiles (opponents, looks, balls, beaches) ---------- */
.wb-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(118px * var(--wb-fs)), 1fr)); gap: 8px; }
.wb-tile { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 6px 10px; border-radius: 12px; border: 2px solid transparent; background: rgba(255,255,255,.07); cursor: pointer; text-align: center; transition: background .12s, border-color .12s; }
.wb-tile:hover { background: rgba(255,255,255,.13); }
.wb-tile[aria-pressed="true"], .wb-tile[aria-checked="true"] { border-color: var(--wb-acc); background: rgba(255,210,58,.14); }
.wb-tile canvas { width: 84px; height: 84px; }
.wb-tile.wb-wide canvas { width: 100%; height: auto; aspect-ratio: 16 / 9; border-radius: 8px; }
.wb-tile b { font-size: .92em; line-height: 1.15; }
.wb-tile small { color: var(--wb-dim); font-size: .76em; line-height: 1.2; }
.wb-tile.wb-locked { cursor: not-allowed; }
.wb-tile.wb-locked canvas { filter: grayscale(1) brightness(.55); }
.wb-tile .wb-lockic { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%; background: rgba(0,0,0,.5); display: grid; place-items: center; }
.wb-tile .wb-lockic svg { width: 13px; height: 13px; }
.wb-swatch { width: 44px; height: 44px; border-radius: 50%; box-shadow: inset 0 -6px 0 rgba(0,0,0,.18), inset 0 4px 0 rgba(255,255,255,.25); }
.wb-tiles.wb-colors { grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); }

/* ---------- stats and lists ---------- */
.wb-kpis { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
.wb-kpi { background: rgba(255,255,255,.06); border-radius: 12px; padding: 10px 12px; }
.wb-kpi b { display: block; font: 700 calc(26px * var(--wb-fs))/1.05 var(--wb-cond); font-variant-numeric: tabular-nums; }
.wb-kpi span { color: var(--wb-dim); font-size: .82em; }
.wb-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.wb-table th, .wb-table td { padding: 6px 8px; text-align: left; border-bottom: 1px solid rgba(255,255,255,.07); }
.wb-table th { color: var(--wb-dim); font-weight: 600; font-size: .86em; }
.wb-table td.wb-num, .wb-table th.wb-num { text-align: right; }
.wb-list { display: flex; flex-direction: column; gap: 6px; }
.wb-item { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,.06); }
.wb-item .wb-acts { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.wb-ach { display: grid; grid-template-columns: 40px 1fr; gap: 10px; align-items: center; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,.05); }
.wb-ach i { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.08); }
.wb-ach i svg { width: 22px; height: 22px; }
.wb-ach.wb-got i { background: linear-gradient(135deg, #ffd96b, #ff9f43); color: #3a2200; }
.wb-ach.wb-no { opacity: .62; }
.wb-ach b { display: block; }
.wb-ach span { color: var(--wb-dim); font-size: .84em; }
.wb-bar { height: 10px; border-radius: 99px; background: rgba(255,255,255,.12); overflow: hidden; }
.wb-bar i { display: block; height: 100%; background: var(--wb-acc); border-radius: inherit; }

/* ---------- HUD ---------- */
.wb-hud { position: absolute; inset: 0; pointer-events: none; }
.wb-board { position: absolute; top: max(8px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); display: flex; align-items: stretch; gap: 6px; filter: drop-shadow(0 4px 10px rgba(0,0,0,.3)); }
.wb-plate { display: flex; align-items: center; gap: 10px; padding: 4px 6px 4px 12px; border-radius: 14px; background: rgba(8,16,30,.72); border: 1px solid rgba(255,255,255,.12); min-width: calc(150px * var(--wb-fs)); }
.wb-plate.wb-r { flex-direction: row-reverse; padding: 4px 12px 4px 6px; }
.wb-plate .wb-nm { font-weight: 700; font-size: .92em; max-width: 130px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-plate .wb-pts { font: 900 calc(30px * var(--wb-fs))/1 Saira, sans-serif; font-variant-numeric: tabular-nums; min-width: 46px; text-align: center; padding: 4px 8px; border-radius: 10px; background: var(--c, #2a6fdb); color: #fff; text-shadow: 0 2px 0 rgba(0,0,0,.25); }
.wb-plate .wb-pts.wb-pop { animation: wb-pop .35s ease-out; }
@keyframes wb-pop { 0% { transform: scale(1); } 40% { transform: scale(1.22); } 100% { transform: scale(1); } }
.wb-sets { display: flex; gap: 3px; }
.wb-sets i { width: 8px; height: 8px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.6); }
.wb-sets i.wb-on { background: var(--wb-acc2); border-color: var(--wb-acc2); }
.wb-srv { width: 14px; height: 14px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fff, #ffd23a 60%, #c99400); visibility: hidden; flex: none; }
.wb-srv.wb-on { visibility: visible; }
.wb-mid { display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 0 8px; border-radius: 12px; background: rgba(8,16,30,.6); font-size: .74em; color: var(--wb-dim); text-align: center; line-height: 1.2; min-width: 64px; }
.wb-mid b { color: var(--wb-ink); font-size: 1.1em; }
.wb-touchdots { position: absolute; top: calc(max(8px, env(safe-area-inset-top)) + 54px * var(--wb-fs)); display: flex; gap: 4px; }
.wb-touchdots i { width: 10px; height: 10px; border-radius: 50%; background: rgba(255,255,255,.25); }
.wb-touchdots i.wb-on { background: #fff; }
.wb-touchdots i.wb-over { background: var(--wb-bad); }
.wb-msg { position: absolute; left: 50%; top: 36%; transform: translate(-50%, -50%); text-align: center; pointer-events: none; }
.wb-msg b { display: block; font: 900 calc(48px * var(--wb-fs))/1 Saira, sans-serif; font-stretch: 110%; text-shadow: 0 4px 0 rgba(0,0,0,.28), 0 0 24px rgba(0,0,0,.25); white-space: nowrap; }
.wb-msg span { display: inline-block; margin-top: 8px; padding: 4px 12px; border-radius: 99px; background: rgba(8,16,30,.65); font-weight: 700; }
.wb-msg.wb-show { animation: wb-msg .5s cubic-bezier(.2,1.4,.4,1); }
@keyframes wb-msg { from { opacity: 0; transform: translate(-50%, -50%) scale(.6); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
.wb-hudbtn { position: absolute; top: max(8px, env(safe-area-inset-top)); right: max(8px, env(safe-area-inset-right)); pointer-events: auto; width: 44px; height: 44px; border-radius: 50%; border: 1px solid rgba(255,255,255,.2); background: rgba(8,16,30,.6); display: grid; place-items: center; cursor: pointer; }
.wb-hudbtn svg { width: 20px; height: 20px; }
.wb-netinfo { position: absolute; top: max(10px, env(safe-area-inset-top)); left: max(10px, env(safe-area-inset-left)); padding: 4px 10px; border-radius: 99px; background: rgba(8,16,30,.6); font-size: .78em; display: flex; gap: 6px; align-items: center; }
.wb-netinfo i { width: 8px; height: 8px; border-radius: 50%; background: var(--wb-good); }
.wb-netinfo.wb-ok i { background: #ffb547; } .wb-netinfo.wb-bad i { background: var(--wb-bad); }
.wb-fps { position: absolute; bottom: 6px; left: 8px; font: 11px ui-monospace, monospace; color: rgba(255,255,255,.75); background: rgba(0,0,0,.35); padding: 2px 6px; border-radius: 6px; }
.wb-diag { position: absolute; bottom: 26px; left: 8px; right: 8px; max-width: 760px; font: 11px/1.35 ui-monospace, monospace; color: rgba(255,255,255,.8); background: rgba(0,0,0,.45); padding: 3px 8px; border-radius: 6px; pointer-events: none; }
.wb-train { position: absolute; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); max-width: min(92%, 640px); padding: 10px 16px; border-radius: 14px; background: rgba(8,16,30,.78); border: 1px solid rgba(255,255,255,.14); text-align: center; pointer-events: auto; }
.wb-train b { font: 700 calc(20px * var(--wb-fs))/1.15 var(--wb-cond); text-transform: uppercase; letter-spacing: .02em; }
.wb-train p { margin: 4px 0 0; }
.wb-train .wb-cnt { font: 900 calc(22px * var(--wb-fs))/1 Saira, sans-serif; color: var(--wb-acc2); }
.wb-train .wb-row { display: flex; gap: 8px; justify-content: center; margin-top: 8px; flex-wrap: wrap; }
.wb-instant { display: flex; align-items: center; gap: 12px; padding: 6px 8px 6px 14px; }

/* ---------- touch ---------- */
.wb-touch { position: absolute; inset: 0; pointer-events: auto; touch-action: none; }
.wb-tbtn { position: absolute; width: calc(78px * var(--ts, 1)); height: calc(78px * var(--ts, 1)); border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.18); border: 2px solid rgba(255,255,255,.45); opacity: var(--to, .55); transition: background .06s, transform .06s; }
.wb-tbtn svg { width: 46%; height: 46%; }
.wb-tbtn.wb-on { background: rgba(255,255,255,.5); transform: scale(.94); }
.wb-tbtn.wb-jump { width: calc(96px * var(--ts, 1)); height: calc(96px * var(--ts, 1)); }
.wb-tzone { position: absolute; top: 0; bottom: 0; }
.wb-tzone.wb-p1 { border-right: 1px dashed rgba(255,255,255,.18); }

/* ---------- toasts and dialogs ---------- */
.wb-toasts { position: absolute; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 6px; pointer-events: none; z-index: 30; width: min(92%, 520px); }
.wb-toast { padding: 9px 16px; border-radius: 12px; background: rgba(8,16,30,.92); border: 1px solid rgba(255,255,255,.16); box-shadow: 0 8px 24px rgba(0,0,0,.35); animation: wb-in .2s ease-out; text-align: center; }
.wb-toast.wb-gold { border-color: rgba(255,181,71,.7); }
.wb-modal { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(3,8,16,.62); z-index: 40; padding: 16px; animation: wb-in .15s ease-out; }
.wb-dialog { width: min(460px, 100%); max-height: 100%; overflow: auto; background: #0e1d33; border: 1px solid var(--wb-line); border-radius: 18px; padding: 18px; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
.wb-dialog h2 { margin: 0 0 8px; font: 900 calc(30px * var(--wb-fs))/1 var(--wb-disp); text-transform: uppercase; letter-spacing: .02em; }
.wb-dialog p { margin: 0 0 10px; }
.wb-dialog .wb-foot { padding-top: 8px; }

/* ---------- results ---------- */
.wb-res-head { text-align: center; margin-bottom: 10px; }
.wb-res-head .wb-h { font-size: calc(46px * var(--wb-fs)); font-weight: 900; }
.wb-res-why { margin: 2px auto 8px; max-width: 46ch; font-weight: 650; color: var(--wb-fg, #fff); opacity: .9; }
.wb-res-head .wb-score { font: 900 calc(34px * var(--wb-fs))/1 Saira, sans-serif; margin-top: 4px; font-variant-numeric: tabular-nums; }
.wb-xplines { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; font-variant-numeric: tabular-nums; }
.wb-xplines .wb-sum { font-weight: 800; border-top: 1px solid var(--wb-line); padding-top: 4px; }
.wb-cmp td.wb-l { text-align: right; } .wb-cmp td.wb-c { text-align: center; color: var(--wb-dim); font-size: .86em; }
.wb-cmp td.wb-best { color: var(--wb-acc2); font-weight: 800; }

/* ---------- replay viewer ---------- */
.wb-rbar { position: absolute; left: 50%; bottom: max(12px, env(safe-area-inset-bottom)); transform: translateX(-50%); width: min(96%, 760px); display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 16px; background: rgba(8,16,30,.82); border: 1px solid rgba(255,255,255,.14); pointer-events: auto; }
.wb-rbar .wb-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.wb-rbar input[type=range] { flex: 1; accent-color: var(--wb-acc2); min-height: 26px; }
.wb-rbar .wb-time { font: 12px ui-monospace, monospace; color: var(--wb-dim); min-width: 92px; text-align: center; }
.wb-hl { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
.wb-hl button { flex: none; min-height: 30px; padding: 0 10px; border-radius: 99px; border: 1px solid var(--wb-line); background: rgba(255,255,255,.07); cursor: pointer; font-size: .82em; }

/* ---------- online ---------- */
.wb-code { font: 900 calc(40px * var(--wb-fs))/1 Saira, ui-monospace, monospace; letter-spacing: .16em; text-align: center; padding: 12px; border-radius: 12px; background: rgba(0,0,0,.3); user-select: all; -webkit-user-select: all; }
.wb-players { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.wb-pl { display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 12px; background: rgba(255,255,255,.06); }
.wb-pl canvas { width: 44px; height: 52px; }
.wb-pl .wb-st { font-size: .82em; color: var(--wb-dim); }
.wb-pl .wb-st.wb-ok { color: var(--wb-good); }
.wb-spin { width: 20px; height: 20px; border-radius: 50%; border: 3px solid rgba(255,255,255,.2); border-top-color: var(--wb-acc); animation: wb-spin 1s linear infinite; display: inline-block; vertical-align: middle; }
@keyframes wb-spin { to { transform: rotate(360deg); } }

/* ---------- local setup ---------- */
.wb-lp { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.wb-lp .wb-panel { margin: 0; }
.wb-lp .wb-ready { width: 100%; margin-top: 10px; }
.wb-lp .wb-ready[aria-pressed="true"] { background: var(--wb-good); color: #04210f; border-color: transparent; }

/* ---------- small and narrow screens ---------- */
@container wbroot (max-width: 760px) {
  .wb-main { grid-template-columns: 1fr; align-items: start; overflow: auto; }
  .wb-side { justify-self: stretch; width: 100%; align-self: start; }
  .wb-logo .wb-h { font-size: calc(32px * var(--wb-fs)); }
  .wb-screen { background: rgba(5,12,24,0.72); }
  .wb-lp, .wb-players { grid-template-columns: 1fr; }
  .wb-field { grid-template-columns: 1fr; }
  .wb-plate { min-width: 0; gap: 6px; padding-left: 8px; } .wb-plate.wb-r { padding-right: 8px; }
  .wb-plate .wb-nm { max-width: 70px; font-size: .8em; }
  .wb-plate .wb-pts { font-size: calc(24px * var(--wb-fs)); min-width: 38px; }
  .wb-msg b { font-size: calc(34px * var(--wb-fs)); }
  .wb-hudbtn { top: calc(max(8px, env(safe-area-inset-top)) + 58px); width: 40px; height: 40px; }
}
@container wbroot (max-height: 640px) and (min-width: 700px) {
  .wb-main { grid-template-columns: minmax(320px, 540px) 1fr; }
  .wb-menu { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; align-content: start; }
  .wb-mi { grid-template-columns: 26px 1fr; padding: 7px 10px; }
  .wb-mi > span:last-child { display: none; }
  .wb-mi svg { width: 22px; height: 22px; }
  .wb-mi:not(.wb-hero) div > span { display: none; }
  .wb-mi.wb-hero, .wb-mi.wb-out { grid-column: 1 / -1; }
  .wb-logo { margin-bottom: 8px; }
  .wb-logo canvas { width: 44px; height: 48px; }
}
@container wbroot (max-height: 440px) {
  .wb-main { align-items: start; overflow: auto; }
  .wb-logo { margin-bottom: 6px; } .wb-logo canvas { display: none; }
  .wb-mi { padding: 5px 10px; } .wb-mi span { display: none; }
  .wb-top { margin-bottom: 6px; }
  .wb-mid { display: none; }
}

/* ---------- high contrast and reduced motion ---------- */
.wb-root.wb-contrast { --wb-panel: #050a14; --wb-panel2: #050a14; --wb-line: rgba(255,255,255,.6); --wb-dim: #dfe8f5; }
.wb-root.wb-contrast .wb-screen { background: rgba(0,0,0,.86); }
.wb-root.wb-contrast .wb-mi, .wb-root.wb-contrast .wb-tile, .wb-root.wb-contrast .wb-btn { border-color: rgba(255,255,255,.6); }
.wb-root.wb-calm *, .wb-root.wb-calm *::before, .wb-root.wb-calm *::after { animation: none !important; transition: none !important; }
@media (prefers-reduced-motion: reduce) { .wb-root *, .wb-root *::before, .wb-root *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; } }
`;
