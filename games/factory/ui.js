// Markup and styles of Factory Tycoon, scoped under .ft, plus small helpers for the panels.
export const css = `
.ft { position: absolute; inset: 0; overflow: hidden; container: ft / size; isolation: isolate; background: #10161f; color: #eef3fb; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
  --ft-glass: rgba(12, 19, 31, 0.82); --ft-glass2: rgba(20, 31, 50, 0.92); --ft-line: rgba(255,255,255,0.12); --ft-line2: rgba(255,255,255,0.2);
  --ft-dim: #a3b4cd; --ft-dim2: #7084a3; --ft-acc: #ffd23a; --ft-acc2: #ffe07a; --ft-ink: #201800; --ft-good: #3fd18b; --ft-bad: #ff6a5a; --ft-warn: #ffb547; --ft-blue: #5ac8ff;
  --ft-display: 'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif; --ft-cond: 'Barlow Condensed', 'Arial Narrow', sans-serif; --ft-body: 'Archivo', 'Segoe UI', system-ui, sans-serif;
  font: 14px/1.4 var(--ft-body); text-align: left; user-select: none; -webkit-user-select: none; }
.ft [hidden] { display: none !important; }
.ft canvas.ft-gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; outline: none; }
.ft button { font: inherit; color: inherit; cursor: pointer; }
.ft button:disabled { cursor: default; }
.ft :focus-visible { outline: 3px solid var(--ft-acc); outline-offset: 2px; }
.ft kbd { display: inline-block; min-width: 1.4em; padding: 0 5px; border-radius: 4px; border: 1px solid var(--ft-line2); border-bottom-width: 2px; font: 700 11px/1.6 var(--ft-body); text-align: center; background: rgba(255,255,255,0.06); color: #fff; }
.ft .num { font-variant-numeric: tabular-nums; }
.ft .good { color: var(--ft-good); } .ft .bad { color: var(--ft-bad); } .ft .warn { color: var(--ft-warn); } .ft .dim { color: var(--ft-dim); }
.ft .ft-panel { background: var(--ft-glass); border: 1px solid var(--ft-line); border-radius: var(--swg-r-l, 18px); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 10px 30px rgba(0,0,0,0.28); }
.ft .ft-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 34px; padding: 0 12px; border-radius: var(--swg-r-s, 10px); border: 1px solid var(--ft-line); background: rgba(255,255,255,0.06); font-weight: 650; font-size: 13px; transition: background-color .12s, border-color .12s; white-space: nowrap; }
.ft .ft-btn:hover:not(:disabled) { background: rgba(255,255,255,0.13); border-color: var(--ft-line2); }
.ft .ft-btn:disabled { opacity: 0.45; }
.ft .ft-btn.pri { background: var(--ft-acc); color: var(--ft-ink); border-color: transparent; }
.ft .ft-btn.pri:hover:not(:disabled) { background: var(--ft-acc2); }
.ft .ft-btn.warnb { border-color: rgba(255,106,90,0.5); background: rgba(255,106,90,0.14); }
.ft .ft-btn.on { background: var(--ft-acc); color: var(--ft-ink); border-color: transparent; }
.ft .ft-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.ft .ft-eyebrow { font: 700 10.5px/1 var(--ft-body); letter-spacing: 0.15em; text-transform: uppercase; color: var(--ft-dim2); }
.ft .ft-bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,0.1); overflow: hidden; }
.ft .ft-bar i { display: block; height: 100%; background: var(--ft-acc); border-radius: 3px; transition: width .25s; }
.ft .ft-bar.good i { background: var(--ft-good); } .ft .ft-bar.blue i { background: var(--ft-blue); }
.ft img.ic { width: 28px; height: 28px; object-fit: contain; flex: none; image-rendering: auto; }
.ft img.ic.s { width: 22px; height: 22px; } .ft img.ic.l { width: 44px; height: 44px; }

/* top bar */
.ft .ft-top { position: absolute; left: 10px; right: 10px; top: 10px; display: flex; gap: 8px; align-items: stretch; pointer-events: none; z-index: 5; }
.ft .ft-top > * { pointer-events: auto; }
.ft .ft-chip { display: flex; align-items: center; gap: 9px; padding: 6px 12px; min-height: 40px; box-sizing: border-box; }
.ft .ft-money b { font: 800 24px/1 var(--ft-cond); font-variant-numeric: tabular-nums; letter-spacing: 0.01em; }
.ft .ft-money .cr { font: 700 13px var(--ft-cond); color: var(--ft-acc); margin-left: -4px; }
.ft .ft-money small { display: block; font: 600 11.5px/1.2 var(--ft-body); font-variant-numeric: tabular-nums; }
.ft .ft-coin { width: 22px; height: 22px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #ffe98a, #e8a915 60%, #a8730a); box-shadow: inset 0 -2px 0 rgba(0,0,0,0.25); flex: none; }
.ft .ft-power { min-width: 170px; cursor: pointer; }
.ft .ft-power svg { width: 18px; height: 18px; fill: var(--ft-acc); flex: none; }
.ft .ft-power .t { font: 700 13px/1.1 var(--ft-body); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ft .ft-power .ft-bar { width: 100%; margin-top: 4px; }
.ft .ft-power.short svg { fill: var(--ft-bad); animation: ftblink 1s steps(2) infinite; }
@keyframes ftblink { 50% { opacity: 0.35; } }
.ft .ft-clock { font: 700 15px var(--ft-cond); font-variant-numeric: tabular-nums; }
.ft .ft-clock svg { width: 18px; height: 18px; }
.ft .ft-speed { display: flex; gap: 2px; padding: 4px; align-items: center; }
.ft .ft-speed button { width: 32px; height: 30px; border: 0; border-radius: 7px; background: transparent; display: grid; place-items: center; }
.ft .ft-speed button:hover { background: rgba(255,255,255,0.1); }
.ft .ft-speed button.on { background: var(--ft-acc); color: var(--ft-ink); }
.ft .ft-speed svg { width: 15px; height: 15px; fill: currentColor; }
.ft .ft-res { flex: 0 1 220px; min-width: 0; cursor: pointer; }
.ft .ft-res .n { font-weight: 650; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ft .ft-res > div { flex: 1; min-width: 0; }
.ft .ft-nav { margin-left: auto; display: flex; gap: 4px; padding: 4px; align-items: center; }
.ft .ft-nav button { height: 32px; padding: 0 10px; border: 0; border-radius: 8px; background: transparent; display: flex; align-items: center; gap: 6px; font-weight: 650; font-size: 13px; position: relative; }
.ft .ft-nav button:hover { background: rgba(255,255,255,0.1); }
.ft .ft-nav button.on { background: rgba(255,210,58,0.18); color: var(--ft-acc); }
.ft .ft-nav svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ft .ft-nav .dot { position: absolute; right: 4px; top: 4px; width: 7px; height: 7px; border-radius: 50%; background: var(--ft-bad); }
@container ft (max-width: 1180px) { .ft .ft-nav .lbl { display: none; } .ft .ft-nav button { padding: 0 8px; } }
@container ft (max-width: 900px) { .ft .ft-res { display: none !important; } .ft .ft-clock { display: none; } .ft .ft-power { min-width: 120px; } }
@container ft (max-width: 640px) { .ft .ft-top { flex-wrap: wrap; gap: 6px; } .ft .ft-nav { margin-left: 0; } .ft .ft-speed button { width: 28px; } .ft .ft-chip { padding: 4px 9px; min-height: 36px; } .ft .ft-money b { font-size: 20px; } .ft .ft-power { min-width: 0; flex: 1 1 120px; } }

/* goals */
.ft .ft-goals { position: absolute; left: 10px; top: calc(var(--ft-top, 50px) + 8px); width: 250px; padding: 10px 12px; display: grid; gap: 8px; z-index: 4; }
.ft .ft-goals .hd { display: flex; justify-content: space-between; align-items: center; cursor: pointer; }
.ft .ft-goals .g { display: grid; gap: 4px; }
.ft .ft-goals .g b { font-size: 12.5px; font-weight: 700; }
.ft .ft-goals .g span { font-size: 12px; color: var(--ft-dim); line-height: 1.3; }
.ft .ft-goals .g .row { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--ft-dim); font-variant-numeric: tabular-nums; }
.ft .ft-goals.min .g, .ft .ft-goals.min .c { display: none; }
.ft .ft-goals .c { display: flex; gap: 8px; align-items: center; font-size: 12px; }
.ft .ft-goals .c > div { flex: 1; min-width: 0; display: grid; gap: 3px; }
@container ft (max-width: 760px) { .ft .ft-goals { display: none; } }

/* toasts and hints */
.ft .ft-toasts { position: absolute; left: 50%; top: calc(var(--ft-top, 50px) + 8px); transform: translateX(-50%); display: grid; gap: 6px; justify-items: center; z-index: 8; pointer-events: none; width: min(520px, calc(100% - 20px)); }
.ft .ft-toast { padding: 9px 14px; border-radius: 10px; background: var(--ft-glass2); border: 1px solid var(--ft-line); font-weight: 600; font-size: 13px; box-shadow: 0 10px 24px rgba(0,0,0,0.3); animation: ftin .2s ease; display: flex; gap: 10px; align-items: center; }
.ft .ft-toast.good { border-color: rgba(63,209,139,0.55); } .ft .ft-toast.bad { border-color: rgba(255,106,90,0.6); } .ft .ft-toast.gold { border-color: rgba(255,210,58,0.7); background: rgba(48,38,8,0.92); }
.ft .ft-toast.out { opacity: 0; transition: opacity .4s; }
@keyframes ftin { from { opacity: 0; transform: translateY(-6px); } }
.ft .ft-hint { position: absolute; left: 50%; bottom: 172px; transform: translateX(-50%); padding: 8px 14px; border-radius: 10px; background: rgba(12,19,31,0.88); font-size: 13px; z-index: 6; pointer-events: none; max-width: calc(100% - 40px); text-align: center; }
.ft .ft-tip { position: absolute; z-index: 9; pointer-events: none; padding: 8px 11px; border-radius: 9px; background: rgba(9,14,23,0.92); border: 1px solid var(--ft-line); font-size: 12.5px; line-height: 1.4; max-width: 280px; box-shadow: 0 8px 20px rgba(0,0,0,0.35); }
.ft .ft-tip small { color: var(--ft-dim); }

/* build bar */
.ft .ft-build { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); width: min(980px, calc(100% - 20px)); display: grid; gap: 6px; padding: 8px; z-index: 5; box-sizing: border-box; }
.ft .ft-brow { display: flex; gap: 6px; align-items: center; min-width: 0; }
.ft .ft-tools { display: flex; gap: 4px; flex: none; }
.ft .ft-tools button { width: 38px; height: 34px; border-radius: 9px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.05); display: grid; place-items: center; }
.ft .ft-tools button:hover { background: rgba(255,255,255,0.12); }
.ft .ft-tools button.on { background: var(--ft-acc); color: var(--ft-ink); border-color: transparent; }
.ft .ft-tools svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ft .ft-cats { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
.ft .ft-cats button { height: 34px; padding: 0 12px; border-radius: 9px; border: 0; background: transparent; color: var(--ft-dim); font-weight: 700; font-size: 13px; white-space: nowrap; display: flex; gap: 6px; align-items: center; }
.ft .ft-cats button:hover { color: #fff; background: rgba(255,255,255,0.07); }
.ft .ft-cats button.on { color: #fff; background: rgba(255,255,255,0.12); }
.ft .ft-cats kbd { opacity: 0.7; }
.ft .ft-bhide { margin-left: auto; flex: none; }
.ft .ft-items { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: thin; }
.ft .ft-item { flex: none; width: 92px; display: grid; justify-items: center; gap: 2px; padding: 6px 4px 5px; border-radius: 10px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.04); position: relative; }
.ft .ft-item:hover:not(:disabled) { background: rgba(255,255,255,0.1); border-color: var(--ft-line2); }
.ft .ft-item.on { border-color: var(--ft-acc); background: rgba(255,210,58,0.14); }
.ft .ft-item img { width: 46px; height: 46px; object-fit: contain; }
.ft .ft-item .n { font-size: 11.5px; font-weight: 650; line-height: 1.15; text-align: center; height: 2.3em; display: flex; align-items: center; }
.ft .ft-item .p { font: 700 12px var(--ft-cond); color: var(--ft-acc); font-variant-numeric: tabular-nums; }
.ft .ft-item .p.no { color: var(--ft-bad); }
.ft .ft-item:disabled { opacity: 0.5; }
.ft .ft-item:disabled img { filter: grayscale(1) brightness(0.7); }
.ft .ft-item .lock { position: absolute; top: 4px; right: 5px; width: 14px; height: 14px; fill: none; stroke: var(--ft-dim); stroke-width: 2; }
.ft .ft-item .hk { position: absolute; top: 3px; left: 6px; font: 700 10px var(--ft-body); color: var(--ft-dim2); }
.ft .ft-build.min .ft-items { display: none; }
.ft.bmin .ft-hint { bottom: 70px; }
@container ft (max-width: 640px) { .ft .ft-item { width: 76px; } .ft .ft-item img { width: 38px; height: 38px; } .ft .ft-cats kbd { display: none; } }

/* info panel */
.ft .ft-info { position: absolute; right: 10px; top: calc(var(--ft-top, 50px) + 8px); width: 300px; max-height: calc(100% - var(--ft-top, 50px) - 160px); overflow-y: auto; padding: 12px; display: grid; gap: 10px; z-index: 6; align-content: start; scrollbar-width: thin; }
.ft .ft-info h3 { margin: 0; font: 800 22px/1 var(--ft-cond); text-transform: uppercase; letter-spacing: 0.02em; }
.ft .ft-info .hd { display: flex; gap: 10px; align-items: center; }
.ft .ft-info .hd > div { flex: 1; min-width: 0; }
.ft .ft-info .x { width: 30px; height: 30px; border-radius: 8px; border: 0; background: rgba(255,255,255,0.07); display: grid; place-items: center; flex: none; }
.ft .ft-info .x svg { width: 14px; height: 14px; stroke: currentColor; stroke-width: 2.4; fill: none; }
.ft .ft-info p { margin: 0; font-size: 12.5px; color: var(--ft-dim); }
.ft .ft-status { display: flex; gap: 8px; align-items: center; font-weight: 650; font-size: 13px; }
.ft .ft-status::before { content: ''; width: 9px; height: 9px; border-radius: 50%; background: var(--st, var(--ft-dim2)); flex: none; }
.ft .ft-status.ok { --st: var(--ft-good); } .ft .ft-status.warn { --st: var(--ft-warn); } .ft .ft-status.bad { --st: var(--ft-bad); }
.ft .ft-kv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; font-size: 12.5px; }
.ft .ft-kv span:nth-child(odd) { color: var(--ft-dim); }
.ft .ft-kv span:nth-child(even) { text-align: right; font-weight: 650; font-variant-numeric: tabular-nums; }
.ft .ft-slots { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.ft .ft-slot { display: flex; align-items: center; gap: 4px; padding: 3px 7px 3px 3px; border-radius: 8px; background: rgba(255,255,255,0.06); font: 700 13px var(--ft-cond); font-variant-numeric: tabular-nums; }
.ft .ft-slot.miss { box-shadow: inset 0 0 0 1px rgba(255,106,90,0.6); }
.ft .ft-arrow { color: var(--ft-dim2); font-weight: 800; }
.ft .ft-recipes { display: grid; gap: 5px; }
.ft .ft-recipe { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 6px 8px; border-radius: 9px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.03); text-align: left; width: 100%; }
.ft .ft-recipe:hover:not(:disabled) { background: rgba(255,255,255,0.09); }
.ft .ft-recipe.on { border-color: var(--ft-acc); background: rgba(255,210,58,0.1); }
.ft .ft-recipe .t { margin-left: auto; font-size: 11.5px; color: var(--ft-dim); }
.ft .ft-recipe:disabled { opacity: 0.45; }
.ft .ft-acts { display: flex; gap: 6px; flex-wrap: wrap; }
.ft .ft-acts .ft-btn { flex: 1 1 auto; }
.ft .ft-filter { display: grid; grid-template-columns: repeat(auto-fill, minmax(34px, 1fr)); gap: 4px; }
.ft .ft-filter button { height: 34px; border-radius: 8px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.04); display: grid; place-items: center; padding: 0; }
.ft .ft-filter button.on { border-color: var(--ft-acc); background: rgba(255,210,58,0.16); }
.ft .ft-filter img { width: 24px; height: 24px; }
@container ft (max-width: 760px) { .ft .ft-info { top: auto; bottom: 150px; right: 10px; left: 10px; width: auto; max-height: 45%; } }

/* layers: menus and dialogs */
.ft .ft-layer { position: absolute; inset: 0; display: flex; padding: 16px; overflow-y: auto; z-index: 20; box-sizing: border-box; }
.ft .ft-layer.dim { background: rgba(6, 10, 18, 0.6); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
.ft .ft-card { margin: auto; background: var(--ft-glass2); border: 1px solid var(--ft-line); border-radius: 16px; padding: 20px; box-shadow: 0 30px 70px rgba(0,0,0,0.45); display: grid; gap: 14px; width: min(460px, 100%); box-sizing: border-box; align-content: start; }
.ft .ft-card.wide { width: min(1100px, 100%); max-height: calc(100% - 8px); overflow: hidden; grid-template-rows: auto minmax(0, 1fr); }
.ft .ft-card h2 { margin: 0; font: 900 34px/0.95 var(--ft-display); text-transform: uppercase; letter-spacing: 0.01em; }
.ft .ft-card .mhd { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.ft .ft-card .mhd .sp { margin-left: auto; }
.ft .ft-card .mbody { overflow: auto; min-height: 0; scrollbar-width: thin; padding-right: 2px; }
.ft .ft-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 10px; background: rgba(0,0,0,0.25); }
.ft .ft-tabs button { border: 0; background: transparent; padding: 7px 12px; border-radius: 7px; font-weight: 650; color: var(--ft-dim); }
.ft .ft-tabs button.on { background: rgba(255,255,255,0.12); color: #fff; }

/* title */
.ft #ft-title { align-items: stretch; background: linear-gradient(90deg, rgba(8,12,20,0.9) 0%, rgba(8,12,20,0.55) 45%, rgba(8,12,20,0) 75%); }
.ft .ft-tcard { width: min(440px, 100%); margin: auto 0; display: grid; gap: 12px; padding: 4px 8px; }
.ft .ft-logo { font: 900 min(84px, 9.5cqw)/0.82 var(--ft-display); text-transform: uppercase; letter-spacing: 0.005em; margin: 0; }
.ft .ft-logo span { color: var(--ft-acc); display: block; }
.ft .ft-sub { margin: 0; color: #d4deeb; max-width: 44ch; font-size: 14.5px; }
.ft .ft-mbtn { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 10px 15px; border-radius: 12px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.07); font-weight: 700; font-size: 15px; text-align: left; box-sizing: border-box; }
.ft .ft-mbtn:hover:not(:disabled) { background: rgba(255,255,255,0.14); }
.ft .ft-mbtn small { font-weight: 600; font-size: 12px; color: var(--ft-dim); text-align: right; }
.ft .ft-mbtn.pri { background: var(--ft-acc); color: var(--ft-ink); border-color: transparent; }
.ft .ft-mbtn.pri small { color: rgba(32,24,0,0.75); }
.ft .ft-mbtn.pri .lbl { font: 900 24px/1 var(--ft-display); text-transform: uppercase; letter-spacing: 0.03em; }
.ft .ft-mrow { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ft .ft-keys { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 14px; font-size: 13px; align-items: center; margin: 0; }
.ft .ft-keys dt { justify-self: start; }
.ft .ft-keys dd { margin: 0; color: var(--ft-dim); }
.ft .ft-set { display: grid; gap: 12px; }
.ft .ft-set label { display: grid; gap: 6px; font-weight: 650; font-size: 13px; }
.ft .ft-seg { display: flex; gap: 4px; padding: 3px; border-radius: 9px; background: rgba(0,0,0,0.25); }
.ft .ft-seg button { flex: 1; border: 0; background: transparent; padding: 7px 8px; border-radius: 7px; font-weight: 650; color: var(--ft-dim); font-size: 13px; }
.ft .ft-seg button.on { background: rgba(255,255,255,0.14); color: #fff; }
.ft input[type=range] { width: 100%; accent-color: var(--ft-acc); }
.ft .ft-check { display: flex !important; grid-template-columns: none; align-items: center; gap: 10px !important; cursor: pointer; }
.ft .ft-check input { width: 18px; height: 18px; accent-color: var(--ft-acc); }
.ft .ft-slotlist { display: grid; gap: 6px; }
.ft .ft-saveslot { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 11px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.04); }
.ft .ft-saveslot > div { flex: 1; min-width: 0; }
.ft .ft-saveslot b { display: block; font-size: 13.5px; }
.ft .ft-saveslot span { font-size: 12px; color: var(--ft-dim); }

/* research */
.ft .ft-tree { display: grid; grid-template-columns: repeat(6, minmax(190px, 1fr)); gap: 10px; min-width: 1150px; }
.ft .ft-tier { display: grid; gap: 8px; align-content: start; }
.ft .ft-tier > header { padding: 4px 2px 6px; border-bottom: 2px solid var(--ft-line); }
.ft .ft-tier > header b { display: block; font: 800 16px/1.05 var(--ft-cond); text-transform: uppercase; letter-spacing: 0.02em; }
.ft .ft-tier > header span { font-size: 11.5px; color: var(--ft-dim); }
.ft .ft-node { display: grid; gap: 6px; padding: 10px; border-radius: 11px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.04); }
.ft .ft-node.done { border-color: rgba(63,209,139,0.45); background: rgba(63,209,139,0.08); }
.ft .ft-node.running { border-color: var(--ft-acc); background: rgba(255,210,58,0.1); }
.ft .ft-node.locked { opacity: 0.55; }
.ft .ft-node b { font-size: 13.5px; }
.ft .ft-node p { margin: 0; font-size: 11.5px; color: var(--ft-dim); line-height: 1.35; }
.ft .ft-node .cost { display: flex; flex-wrap: wrap; gap: 4px; }
.ft .ft-node .req { font-size: 11px; color: var(--ft-dim2); }
.ft .ft-node .ft-btn { min-height: 30px; }
.ft .ft-unl { display: flex; gap: 3px; flex-wrap: wrap; }

/* market and tables */
.ft table.ft-tab { width: 100%; border-collapse: collapse; font-size: 13px; }
.ft .ft-tab th { text-align: left; font: 700 10.5px var(--ft-body); letter-spacing: 0.1em; text-transform: uppercase; color: var(--ft-dim2); padding: 6px 8px; position: sticky; top: 0; background: #142034; z-index: 1; }
.ft .ft-tab td { padding: 5px 8px; border-top: 1px solid rgba(255,255,255,0.06); font-variant-numeric: tabular-nums; vertical-align: middle; }
.ft .ft-tab td.r, .ft .ft-tab th.r { text-align: right; }
.ft .ft-tab .nm { display: flex; align-items: center; gap: 8px; font-weight: 650; }
.ft .ft-tab select { background: #1b2a44; color: #fff; border: 1px solid var(--ft-line); border-radius: 7px; height: 28px; font: 600 12px var(--ft-body); }
.ft .ft-tab .ft-btn { min-height: 28px; padding: 0 9px; font-size: 12px; }
.ft .ft-banner { display: flex; gap: 10px; align-items: center; padding: 9px 12px; border-radius: 10px; background: rgba(255,210,58,0.12); border: 1px solid rgba(255,210,58,0.4); font-size: 13px; }

/* stats */
.ft .ft-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; }
.ft .ft-sbox { padding: 12px; border-radius: 12px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.03); display: grid; gap: 8px; align-content: start; }
.ft .ft-sbox canvas { width: 100%; height: 140px; display: block; }
.ft .ft-big { font: 800 28px/1 var(--ft-cond); font-variant-numeric: tabular-nums; }
.ft .ft-legend { display: flex; gap: 12px; font-size: 12px; color: var(--ft-dim); }
.ft .ft-legend i { display: inline-block; width: 10px; height: 3px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }

/* orders */
.ft .ft-orders { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
@container ft (max-width: 800px) { .ft .ft-orders { grid-template-columns: minmax(0, 1fr); } }
.ft .ft-goal { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 10px; padding: 9px 10px; border-radius: 10px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.03); align-items: center; }
.ft .ft-goal.done { border-color: rgba(63,209,139,0.4); }
.ft .ft-goal .ck { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--ft-line2); display: grid; place-items: center; grid-row: span 2; }
.ft .ft-goal.done .ck { background: var(--ft-good); border-color: var(--ft-good); }
.ft .ft-goal.done .ck::after { content: ''; width: 9px; height: 5px; border-left: 2.5px solid #052; border-bottom: 2.5px solid #052; transform: rotate(-45deg) translate(1px, -1px); }
.ft .ft-goal b { font-size: 13px; }
.ft .ft-goal span { font-size: 12px; color: var(--ft-dim); }
.ft .ft-goal .rw { font: 700 12.5px var(--ft-cond); color: var(--ft-acc); }
.ft .ft-contract { display: grid; gap: 7px; padding: 11px; border-radius: 11px; border: 1px solid var(--ft-line); background: rgba(255,255,255,0.04); }
.ft .ft-contract.act { border-color: rgba(90,200,255,0.5); }
.ft .ft-contract .top { display: flex; gap: 10px; align-items: center; }
.ft .ft-contract .top > div { flex: 1; min-width: 0; }
.ft .ft-contract b { font-size: 13.5px; }
.ft .ft-contract .meta { display: flex; justify-content: space-between; font-size: 12px; color: var(--ft-dim); font-variant-numeric: tabular-nums; }
.ft .ft-list { display: grid; gap: 7px; align-content: start; }

/* tutorial */
.ft .ft-tut { position: absolute; left: 10px; top: calc(var(--ft-top, 50px) + 8px); width: min(390px, calc(100% - 20px)); max-height: calc(100% - var(--ft-top, 50px) - 170px); overflow-y: auto; padding: 13px 15px; display: grid; gap: 8px; z-index: 7; border-color: rgba(255,210,58,0.55); box-sizing: border-box; scrollbar-width: thin; }
.ft.tut-on .ft-goals { display: none; }
.ft.tut-on .ft-toasts { top: auto; bottom: 172px; }
.ft.tut-on.bmin .ft-toasts { bottom: 70px; }
@container ft (max-width: 760px) { .ft .ft-tut { right: 10px; width: auto; } }
.ft .ft-tut-hd { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; border: 0; background: transparent; padding: 0; text-align: left; width: 100%; }
.ft .ft-tut-hd b { font: 800 18px/1.05 var(--ft-cond); text-transform: uppercase; letter-spacing: 0.02em; }
.ft .ft-tut-hd span { font-size: 11.5px; color: var(--ft-dim); white-space: nowrap; }
.ft .ft-tut-body { display: grid; gap: 8px; }
.ft .ft-tut.min .ft-tut-body { display: none; }
.ft .ft-tut p { margin: 0; font-size: 13px; color: #dbe4ef; line-height: 1.5; }
.ft .ft-tut p b { color: #fff; }
.ft .ft-tut .ft-tut-warn { padding: 8px 10px; border-radius: 9px; background: rgba(255,106,90,0.14); border: 1px solid rgba(255,106,90,0.5); }
.ft .ft-tut .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
/* what the introduction points at */
.ft .ft-pulse { position: relative; z-index: 1; animation: ftpulse 1.3s ease-in-out infinite; }
@keyframes ftpulse { 0%, 100% { box-shadow: 0 0 0 2px var(--ft-acc), 0 0 0 0 rgba(255,210,58,0.6); } 50% { box-shadow: 0 0 0 2px var(--ft-acc), 0 0 0 8px rgba(255,210,58,0); } }
@media (prefers-reduced-motion: reduce) { .ft .ft-pulse { animation: none; box-shadow: 0 0 0 3px var(--ft-acc); } }
/* inputs and outputs in the info panel */
.ft .ft-io { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,0.04); border: 1px solid var(--ft-line); }
.ft .ft-io p { margin: 0; font-size: 12.5px; color: #d4deeb; line-height: 1.45; }
.ft .ft-io img.ic.s { width: 18px; height: 18px; vertical-align: -4px; }
.ft .ft-io.warnbox { background: rgba(255,106,90,0.12); border-color: rgba(255,106,90,0.55); font-size: 12.5px; line-height: 1.45; display: block; }
.ft .ft-btn.armed { background: var(--ft-bad); color: #fff; border-color: transparent; }


/* low screens (phones in landscape, small frames) */
@container ft (max-height: 540px) {
  .ft .ft-goals { display: none; }
  .ft .ft-top { top: 6px; left: 6px; right: 6px; gap: 6px; }
  .ft .ft-chip { min-height: 34px; padding: 4px 10px; }
  .ft .ft-money b { font-size: 20px; }
  .ft .ft-nav button, .ft .ft-speed button { height: 28px; }
  .ft .ft-build { bottom: 6px; padding: 5px; gap: 4px; }
  .ft .ft-tools button, .ft .ft-cats button { height: 30px; }
  .ft .ft-item { width: 62px; padding: 4px 2px 3px; }
  .ft .ft-item img { width: 30px; height: 30px; }
  .ft .ft-item .n { font-size: 10.5px; height: 2.2em; }
  .ft .ft-item .hk { display: none; }
  .ft .ft-tut { width: min(360px, calc(100% - 20px)); max-height: calc(100% - var(--ft-top, 44px) - 130px); padding: 9px 11px; gap: 5px; }
  .ft .ft-tut p { font-size: 12px; }
  .ft .ft-tut-hd b { font-size: 15px; }
  .ft .ft-info { max-height: calc(100% - var(--ft-top, 44px) - 125px); }
  .ft .ft-hint { bottom: 122px; }
  .ft.tut-on .ft-toasts { bottom: 122px; }
  .ft .ft-touchbar { bottom: 122px; }
  .ft .ft-card.wide { max-height: 100%; }
}
.ft .ft-loading { position: absolute; inset: 0; display: grid; place-items: center; background: #0a1019; z-index: 40; font-weight: 650; color: var(--ft-dim); }
.ft .ft-fps { position: absolute; right: 12px; bottom: 140px; font: 700 12px var(--ft-body); color: var(--ft-dim); z-index: 4; pointer-events: none; font-variant-numeric: tabular-nums; }
.ft .ft-touchbar { position: absolute; right: 10px; bottom: 150px; display: grid; gap: 6px; z-index: 6; }
.ft .ft-touchbar .ft-btn { min-height: 44px; }
`;

export const ICON = {
  coin: '<span class="ft-coin"></span>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="#ffd23a" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5" fill="#ffd23a"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="#cfd9ff"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  play1: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  play2: '<svg viewBox="0 0 24 24"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z"/></svg>',
  play3: '<svg viewBox="0 0 24 24"><path d="M1 5l7 7-7 7zM8.5 5l7 7-7 7zM16 5l7 7-7 7z"/></svg>',
  flask: '<svg viewBox="0 0 24 24"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 14h9"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.5 11h10L20 7H6.2"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>',
  plug: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  cursor: '<svg viewBox="0 0 24 24"><path d="M5 3l14 7-6 2-2 6z"/></svg>',
  hammer: '<svg viewBox="0 0 24 24"><path d="M3 21l9-9M14 4l6 6-3 3-6-6zM12.5 5.5 9 2 6 5l3.5 3.5"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/></svg>',
  rotate: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg>',
  lock: '<svg class="lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  ports: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="8" height="8" rx="1"/><path d="M2 12h4M4 10l2 2-2 2" stroke="#3fd18b"/><path d="M18 12h4M20 10l2 2-2 2" stroke="#ffd23a"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
};

export const html = `
<canvas class="ft-gl" id="ft-gl" tabindex="0" aria-label="Spielfeld Factory Tycoon"></canvas>
<div id="ft-hud" hidden>
  <div class="ft-top">
    <div class="ft-panel ft-chip ft-money" title="Kontostand · Betriebsgewinn pro Minute (Einnahmen minus Wartung)">${ICON.coin}<div><b id="ft-money" class="num">0</b> <span class="cr">CR</span><small id="ft-rate" class="num">+0 / min</small></div></div>
    <div class="ft-panel ft-chip ft-power" id="ft-power" title="Strom: Erzeugung und Verbrauch (P: Stromnetz anzeigen)">${ICON.bolt}<div style="flex:1;min-width:0"><div class="t" id="ft-ptext">0 / 0 kW</div><div class="ft-bar"><i id="ft-pfill" style="width:0%"></i></div></div></div>
    <div class="ft-panel ft-chip ft-clock" title="Tageszeit"><span id="ft-sunic">${ICON.sun}</span><span id="ft-clock">08:00</span></div>
    <div class="ft-panel ft-chip ft-res" id="ft-res" title="Forschung (F)">${ICON.flask.replace('<svg', '<svg width="18" height="18" fill="none" stroke="#5ac8ff" stroke-width="2"')}<div><div class="n" id="ft-resn">Keine Forschung</div><div class="ft-bar blue"><i id="ft-resf" style="width:0%"></i></div></div></div>
    <div class="ft-panel ft-speed" role="group" aria-label="Spielgeschwindigkeit">
      <button type="button" data-speed="0" title="Pause (Leertaste)">${ICON.pause}</button>
      <button type="button" data-speed="1" title="Normal">${ICON.play1}</button>
      <button type="button" data-speed="2" title="Doppelt">${ICON.play2}</button>
      <button type="button" data-speed="3" title="Dreifach">${ICON.play3}</button>
    </div>
    <nav class="ft-panel ft-nav" aria-label="Fenster">
      <button type="button" data-open="research" title="Forschung (F)">${ICON.flask}<span class="lbl">Forschung</span></button>
      <button type="button" data-open="market" title="Markt und Lager (H)">${ICON.cart}<span class="lbl">Markt</span></button>
      <button type="button" data-open="orders" title="Ziele und Kundenaufträge (O)">${ICON.list}<span class="lbl">Aufträge</span><i class="dot" id="ft-odot" hidden></i></button>
      <button type="button" data-open="stats" title="Statistik (I)">${ICON.chart}<span class="lbl">Statistik</span></button>
      <button type="button" data-tool="land" title="Land kaufen (L)">${ICON.map}<span class="lbl">Land</span></button>
      <button type="button" data-open="menu" title="Menü (Esc)">${ICON.menu}</button>
    </nav>
  </div>
  <aside class="ft-panel ft-goals" id="ft-goals"></aside>
  <div class="ft-toasts" id="ft-toasts"></div>
  <div class="ft-hint" id="ft-hint" hidden></div>
  <div class="ft-panel ft-tut" id="ft-tut" hidden></div>
  <aside class="ft-panel ft-info" id="ft-info" hidden></aside>
  <div class="ft-panel ft-build" id="ft-build">
    <div class="ft-brow">
      <div class="ft-tools">
        <button type="button" data-tool="select" title="Auswählen (Esc)">${ICON.cursor}</button>
        <button type="button" data-tool="demolish" title="Abreissen (X): anklicken oder Rechteck ziehen">${ICON.hammer}</button>
        <button type="button" data-tool="move" title="Verschieben (V)">${ICON.move}</button>
        <button type="button" data-act="rotate" title="Drehen (R)">${ICON.rotate}</button>
        <button type="button" data-act="power" title="Stromnetz anzeigen (P)">${ICON.plug}</button>
        <button type="button" data-act="ports" title="Alle Ein- und Ausgänge zeigen (G): grün = Eingang, gelb = Ausgang">${ICON.ports}</button>
      </div>
      <div class="ft-cats" id="ft-cats" role="tablist"></div>
      <button type="button" class="ft-btn ft-bhide" id="ft-bhide" title="Baumenü ein- und ausklappen (B)">${ICON.chevron}</button>
    </div>
    <div class="ft-items" id="ft-items"></div>
  </div>
  <div class="ft-tip" id="ft-tip" hidden></div>
  <div class="ft-touchbar" id="ft-touchbar" hidden>
    <button type="button" class="ft-btn pri" data-act="confirm" id="ft-tconfirm" hidden>${ICON.check}Hier bauen</button>
    <button type="button" class="ft-btn" data-act="rotate">${ICON.rotate}Drehen</button>
    <button type="button" class="ft-btn" data-act="cancel">${ICON.x}Fertig</button>
  </div>
  <div class="ft-fps" id="ft-fps" hidden></div>
</div>
<div class="ft-layer dim" id="ft-modal" hidden><div class="ft-card wide" id="ft-mcard"></div></div>
<div class="ft-layer" id="ft-title" hidden></div>
<div class="ft-layer dim" id="ft-dialog" hidden><div class="ft-card" id="ft-dcard"></div></div>
<div class="ft-loading" id="ft-loading">Fabrik wird aufgebaut …</div>
`;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('de-CH') : '∞');
export function fmtK(n) {
  if (!Number.isFinite(n)) return '∞';
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2).replace('.', ',') + ' Mrd.';
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace('.', ',') + ' Mio.';
  return fmt(n);
}
export const fmtKw = (kw) => (Math.abs(kw) >= 1000 ? (kw / 1000).toFixed(2).replace('.', ',') + ' MW' : Math.round(kw) + ' kW');
export function fmtDur(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : m ? `${m}:${String(x).padStart(2, '0')} min` : `${x} s`;
}
