// Flaggenquiz: styles and icons. Everything is scoped under .fq so nothing leaks into the site;
// colours and type follow Spielwerk (dark blue panels, yellow for the main actions, Big Shoulders
// Display for headings, Archivo for text). The layout adapts through classes the game sets from
// the size of its frame (fq-side, fq-narrow, fq-short, fq-wide), not from the window.
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${extra}>${d}</svg>`;
export const ICON = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  pause: svg('<path d="M9 6v12M15 6v12"/>'),
  play: svg('<path d="M8 5.5v13l10-6.5z" class="fq-fill"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  cross: svg('<path d="M7 7l10 10M17 7L7 17"/>'),
  bolt: svg('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'),
  sound: svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  cards: svg('<rect x="6.5" y="3.5" width="12" height="15" rx="2"/><path d="M4.5 7v11.5a2 2 0 0 0 2 2h9"/>'),
  redo: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4.5v4.2h4.2"/>'),
  chart: svg('<path d="M4 20h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/>'),
  target: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" class="fq-fill"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  home: svg('<path d="M4 11l8-6.5 8 6.5"/><path d="M6.5 9.5V19h11V9.5"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  shuffle: svg('<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.6M14.4 10c.8-1.6 1.8-3 3.1-3H20"/><path d="M18 4.5L20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5v1a3 3 0 0 0 3.5 3M16 6h3.5v1a3 3 0 0 1-3.5 3M12 13v4M8.5 20h7M10 17h4"/>'),
  globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.5 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.5-3.5-8.5s1-5.9 3.5-8.5z"/>'),
};

export const css = `
.fq { position: absolute; inset: 0; overflow: hidden; container: fq / size; color: var(--fg); font: 15px/1.45 'Archivo', 'Segoe UI', system-ui, -apple-system, sans-serif;
  background: radial-gradient(120% 90% at 50% -20%, #17243d 0%, #0d1420 52%, #080d15 100%);
  -webkit-tap-highlight-color: transparent; -webkit-font-smoothing: antialiased;
  --bg: #0b111b; --bg2: #080d15; --panel: #121b2c; --panel2: #1a2640; --panel3: #22314f; --line: #24334f; --line2: #36496e;
  --fg: #eef3fb; --fg2: #a9b8cf; --fg3: #7587a6; --acc: #ffd23a; --ink: #201800; --game: #8f7dff;
  --good: #3fd18b; --bad: #ff6a5a; --l0: #4a5876; --l1: #f0a33a; --l2: #5fb7ff; --l3: #3fd18b;
  --fd: 'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif; --pad: 20px; --pad: clamp(14px, 2.6cqmin, 28px); }
.fq *, .fq *::before, .fq *::after { box-sizing: border-box; }
.fq [hidden] { display: none !important; }
.fq button { font: inherit; color: inherit; cursor: pointer; }
.fq button:disabled { cursor: default; }
.fq :focus-visible { outline: 3px solid var(--acc); outline-offset: 2px; }
.fq svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.fq svg .fq-fill { fill: currentColor; stroke: none; }
.fq-view { position: absolute; inset: 0; }
.fq-screen { position: absolute; inset: 0; overflow: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: var(--pad); }
.fq-in { width: 100%; max-width: 1080px; margin: 0 auto; display: grid; gap: 18px; align-content: start; }
.fq-disp { font-family: var(--fd); font-weight: 900; text-transform: uppercase; letter-spacing: .01em; line-height: .92; margin: 0; }
.fq-eyebrow { font: 700 11px/1.2 'Archivo', sans-serif; letter-spacing: .16em; text-transform: uppercase; color: var(--fg3); }
.fq-muted { color: var(--fg2); }
.fq-num { font-variant-numeric: tabular-nums; }
/* flags sit in boxes of a fixed size and keep their own proportions inside (object-fit) */
.fq-flagimg { position: absolute; left: var(--fi, 0px); top: var(--fi, 0px); width: calc(100% - 2 * var(--fi, 0px)); height: calc(100% - 2 * var(--fi, 0px)); display: block; object-fit: contain; filter: drop-shadow(0 0 .6px rgba(255,255,255,.55)); }

/* buttons */
.fq-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 18px; border-radius: 12px; border: 1px solid var(--line2);
  background: var(--panel2); font-weight: 700; text-decoration: none; transition: background .15s, border-color .15s, transform .1s; }
.fq-btn:hover { background: var(--panel3); border-color: #4a6290; }
.fq-btn:active { transform: scale(.98); }
.fq-btn.fq-main { background: var(--acc); color: var(--ink); border-color: transparent; font: 900 22px/1 var(--fd); text-transform: uppercase; letter-spacing: .04em; padding: 0 24px; }
.fq-btn.fq-main:hover { filter: brightness(1.07); }
.fq-btn.fq-ghost { background: transparent; }
.fq-btn:disabled { opacity: .42; }
.fq-btn.fq-sm { min-height: 40px; padding: 0 14px; font-size: 14px; border-radius: 10px; }
.fq-ib { display: inline-grid; place-items: center; width: 44px; height: 44px; flex: none; border-radius: 12px; border: 1px solid var(--line); background: rgba(18,27,44,.8); transition: background .15s, border-color .15s; }
.fq-ib:hover { background: var(--panel2); border-color: var(--line2); }
.fq-link { background: none; border: 0; padding: 6px 2px; color: var(--fg2); font-weight: 650; display: inline-flex; align-items: center; gap: 6px; }
.fq-link:hover { color: var(--fg); }

/* chips and segmented control */
.fq-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.fq-chip { display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: var(--fg2); font-weight: 650; white-space: nowrap; transition: background .15s, color .15s, border-color .15s; }
.fq-chip:hover:not(:disabled) { border-color: var(--line2); color: var(--fg); }
.fq-chip small { font-size: 12px; color: var(--fg3); font-variant-numeric: tabular-nums; }
.fq-chip[aria-pressed="true"] { background: var(--fg); color: var(--bg); border-color: var(--fg); }
.fq-chip[aria-pressed="true"] small { color: #55637c; }
.fq-chip:disabled { opacity: .35; }
.fq-seg { display: inline-flex; padding: 4px; gap: 4px; border-radius: 12px; background: var(--bg2); border: 1px solid var(--line); }
.fq-seg button { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 0 12px; border: 0; border-radius: 9px; background: transparent; color: var(--fg2); font-weight: 650; }
.fq-seg button[aria-pressed="true"] { background: var(--panel3); color: var(--fg); }
.fq-seg svg { width: 17px; height: 17px; }

/* panels, screen headers */
.fq-panel { display: grid; gap: 12px; align-content: start; padding: 18px; border-radius: 16px; background: rgba(18,27,44,.86); border: 1px solid var(--line); min-width: 0; }
.fq-panel h3 { margin: 0; font: 900 24px/1 var(--fd); text-transform: uppercase; letter-spacing: .01em; }
.fq-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.fq-head h2 { font-size: 40px; font-size: clamp(30px, 4.6cqmin, 46px); margin-right: auto; }
.fq-head .fq-ib { margin-right: 2px; }

/* the four learning levels */
.fq-bar4 { display: flex; height: 12px; border-radius: 99px; overflow: hidden; background: var(--l0); }
.fq-bar4 i { display: block; height: 100%; transition: width .4s ease; }
.fq-bar4 .b3 { background: var(--l3); } .fq-bar4 .b2 { background: var(--l2); } .fq-bar4 .b1 { background: var(--l1); }
.fq-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13px; color: var(--fg2); }
.fq-legend span { display: inline-flex; align-items: center; gap: 7px; }
.fq-legend b { color: var(--fg); font-variant-numeric: tabular-nums; }
.fq-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; background: var(--c); }
.fq-lv { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--fg2); white-space: nowrap; }
.fq-steps { display: inline-flex; gap: 3px; }
.fq-steps i { width: 14px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.13); }
.fq-steps i.on { background: var(--c); }
.fq-progress { height: 5px; border-radius: 99px; background: rgba(255,255,255,.09); overflow: hidden; }
.fq-progress i { display: block; height: 100%; width: 0; border-radius: inherit; background: var(--game); transition: width .3s ease; }

/* ---------- main menu ---------- */
.fq-menu { padding: 0; display: grid; isolation: isolate; }
.fq-menu .fq-in { max-width: 1120px; padding: var(--pad); gap: 16px; align-self: start; align-self: safe center; position: relative; z-index: 1; }
.fq-mosaic { position: absolute; inset: 0 0 auto 0; height: min(78%, 560px); overflow: hidden; pointer-events: none; opacity: .17;
  -webkit-mask-image: linear-gradient(180deg, #000 0%, rgba(0,0,0,.55) 45%, transparent 100%); mask-image: linear-gradient(180deg, #000 0%, rgba(0,0,0,.55) 45%, transparent 100%); }
.fq-mosaic div { position: absolute; left: -12%; right: -12%; top: -18%; display: grid; grid-template-columns: repeat(12, 1fr); gap: 14px; transform: rotate(-7deg); }
.fq-mosaic img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: 3px; }
.fq-mgrid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; position: relative; }
.fq-mhead { display: grid; gap: 10px; align-content: start; padding-top: 6px; }
.fq-logo { font-size: 64px; font-size: clamp(44px, min(16.5cqw, 13cqh), 96px); text-shadow: 0 6px 30px rgba(0,0,0,.45); }
.fq-logo b { color: var(--acc); font-weight: inherit; }
.fq-lead { margin: 0; color: #c9d5e6; font-size: 16px; max-width: 44ch; }
.fq-mastery { gap: 12px; }
.fq-mnum { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.fq-mnum b { font: 900 54px/.9 var(--fd); font-variant-numeric: tabular-nums; }
.fq-mnum span { color: var(--fg2); font-weight: 600; }
.fq-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; align-content: start; }
.fq-tile { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 12px; align-items: center; text-align: left; min-height: 92px; padding: 16px; border-radius: 16px;
  border: 1px solid var(--line); background: rgba(18,27,44,.9); transition: background .15s, border-color .15s, transform .12s; }
.fq-tile:hover:not(:disabled) { background: var(--panel2); border-color: var(--line2); }
.fq-tile:active:not(:disabled) { transform: scale(.985); }
.fq-tile > svg { grid-row: span 2; width: 26px; height: 26px; color: var(--game); }
.fq-tile strong { font: 900 25px/1 var(--fd); text-transform: uppercase; letter-spacing: .01em; }
.fq-tile span { color: var(--fg2); font-size: 13px; line-height: 1.35; }
.fq-tile.fq-hot { background: linear-gradient(135deg, #ffd23a, #ffbf1f); color: var(--ink); border-color: transparent; }
.fq-tile.fq-hot > svg { color: var(--ink); }
.fq-tile.fq-hot span { color: #4a3a05; }
.fq-tile.fq-hot:hover { filter: brightness(1.05); background: linear-gradient(135deg, #ffd23a, #ffbf1f); }
.fq-tile:disabled { opacity: .5; }
.fq-tile .fq-badge { position: absolute; right: 12px; top: 12px; min-width: 24px; height: 24px; padding: 0 7px; border-radius: 99px; background: var(--bad); color: #fff; font: 800 12px/24px 'Archivo', sans-serif; text-align: center; }
.fq-mfoot { display: flex; align-items: center; gap: 6px 14px; flex-wrap: wrap; font-size: 13px; color: var(--fg3); }
.fq-mfoot .fq-sp { margin-left: auto; }
.fq-wide .fq-mgrid { grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 18px 28px; }
.fq-wide .fq-mhead { grid-column: 1; grid-row: 1; align-self: end; }
.fq-wide .fq-tiles { grid-column: 2; grid-row: 1 / span 2; align-self: center; }
.fq-wide .fq-mastery { grid-column: 1; grid-row: 2; align-self: start; }
.fq-wide .fq-tile { min-height: 118px; }
.fq-wide .fq-logo { font-size: clamp(56px, min(8.8cqw, 14cqh), 112px); }

/* ---------- setup ---------- */
.fq-setup .fq-in { max-width: 920px; gap: 20px; min-height: 100%; align-content: start; align-content: safe center; }
.fq-field { display: grid; gap: 10px; }
.fq-field h3 { margin: 0; font: 700 12px/1.2 'Archivo', sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--fg3); }
.fq-diffs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.fq-diff { display: grid; gap: 4px; text-align: left; padding: 14px; border-radius: 14px; border: 1px solid var(--line); background: rgba(18,27,44,.9); transition: border-color .15s, background .15s; }
.fq-diff:hover { border-color: var(--line2); }
.fq-diff strong { font: 900 22px/1 var(--fd); text-transform: uppercase; }
.fq-diff span { font-size: 13px; color: var(--fg2); line-height: 1.35; }
.fq-diff[aria-pressed="true"] { border-color: var(--acc); background: var(--panel2); box-shadow: inset 0 0 0 1px var(--acc); }
.fq-go { display: flex; align-items: center; gap: 12px 18px; flex-wrap: wrap; padding: 16px 18px; border-radius: 16px; background: var(--panel2); border: 1px solid var(--line2); }
.fq-go div { display: grid; gap: 3px; margin-right: auto; min-width: 0; }
.fq-go strong { font: 900 24px/1 var(--fd); text-transform: uppercase; }
.fq-go small { color: var(--fg2); font-size: 13px; }
.fq-go .fq-main { min-width: 200px; }

/* ---------- quiz ---------- */
.fq-quiz { padding: 0; overflow-x: hidden; overflow-y: auto; display: grid; grid-template-rows: auto auto minmax(min-content, 1fr); }
.fq-hud { display: flex; align-items: center; gap: 10px; padding: 10px 14px 8px; padding: 10px clamp(10px, 2cqw, 18px) 8px; min-width: 0; }
.fq-qn { display: grid; line-height: 1.05; min-width: 0; margin-right: auto; }
.fq-qn span { font: 700 11px/1.2 'Archivo', sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--fg3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fq-qn b { font: 900 26px/1 var(--fd); font-variant-numeric: tabular-nums; white-space: nowrap; }
.fq-hs { display: flex; gap: 6px; }
.fq-st { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 11px; border-radius: 10px; background: rgba(18,27,44,.85); border: 1px solid var(--line); font-weight: 750; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fq-st svg { width: 16px; height: 16px; }
.fq-st small { font-size: 11px; font-weight: 700; color: var(--fg3); text-transform: uppercase; letter-spacing: .08em; }
.fq-st.ok svg { color: var(--good); } .fq-st.no svg { color: var(--bad); } .fq-st.sk svg { color: var(--acc); }
.fq-st.sk.hot { border-color: rgba(255,210,58,.6); }
.fq-bar { margin: 0 14px; margin: 0 clamp(10px, 2cqw, 18px); }
.fq-stage { display: grid; grid-template-rows: minmax(80px, 1fr) auto auto; gap: 16px; gap: clamp(10px, 2.2cqh, 22px); padding: 18px 22px; padding: clamp(10px, 2.6cqh, 28px) clamp(14px, 3cqw, 34px) clamp(12px, 2.4cqh, 24px); width: 100%; max-width: 1000px; margin: 0 auto; min-height: 0; }
.fq-fbox { position: relative; min-height: 0; }
.fq-fbox .fq-flagimg { left: 0; right: 0; width: min(100%, 680px); margin: 0 auto; filter: drop-shadow(0 0 .7px rgba(255,255,255,.6)) drop-shadow(0 16px 34px rgba(0,0,0,.5)); }
.fq-ans-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.fq-ans { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 60px; padding: 8px 14px 8px 10px; border-radius: 14px;
  border: 1px solid #2d3e60; background: rgba(18,27,44,.92); text-align: left; font-size: 17px; font-weight: 650; line-height: 1.2;
  transition: background .15s, border-color .15s, opacity .2s, transform .1s; }
.fq-ans kbd { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--line2); border-bottom-width: 2px; background: var(--bg2); color: var(--fg2); font: 750 14px 'Archivo', sans-serif; }
.fq-ans .fq-mark { width: 26px; height: 26px; display: grid; place-items: center; }
.fq-ans .fq-mark svg { width: 22px; height: 22px; stroke-width: 2.6; }
.fq-ans:hover:not(:disabled) { background: var(--panel2); border-color: #4a6290; }
.fq-ans:active:not(:disabled) { transform: scale(.985); }
.fq .fq-ans:disabled { opacity: 1; }
.fq-ans.is-right { background: rgba(63,209,139,.17); border-color: var(--good); box-shadow: inset 0 0 0 1px var(--good); }
.fq-ans.is-right kbd { background: var(--good); color: #062615; border-color: var(--good); }
.fq-ans.is-right .fq-mark { color: var(--good); }
.fq-ans.is-wrong { background: rgba(255,106,90,.16); border-color: var(--bad); box-shadow: inset 0 0 0 1px var(--bad); }
.fq-ans.is-wrong kbd { background: var(--bad); color: #2a0703; border-color: var(--bad); }
.fq-ans.is-wrong .fq-mark { color: var(--bad); }
.fq-ans.is-dim { opacity: .45 !important; }
.fq-foot { min-height: 72px; display: grid; align-items: center; }
.fq-hint { margin: 0; text-align: center; color: var(--fg3); font-size: 14px; }
.fq-hint kbd { font: 700 12px 'Archivo', sans-serif; padding: 1px 6px; border-radius: 5px; border: 1px solid var(--line2); border-bottom-width: 2px; color: var(--fg2); }
.fq-fb { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px 16px; padding: 10px 10px 10px 16px; border-radius: 14px; background: rgba(18,27,44,.92); border: 1px solid var(--line); }
.fq-fb.ok { border-color: rgba(63,209,139,.45); } .fq-fb.no { border-color: rgba(255,106,90,.45); }
.fq-fbt { display: grid; gap: 2px; min-width: 0; }
.fq-fbt strong { font-size: 16px; line-height: 1.3; }
.fq-fbt strong b { font-weight: 800; }
.fq-fb.ok .fq-fbt em { color: var(--good); } .fq-fb.no .fq-fbt em { color: var(--bad); }
.fq-fbt em { font-style: normal; font-weight: 800; }
.fq-fbt small { color: var(--fg2); font-size: 13px; }
.fq-next { min-width: 150px; }
.fq-next svg { width: 18px; height: 18px; stroke-width: 2.6; }
.fq-enter .fq-flagimg { animation: fq-in .24s ease-out both; }
.fq-enter .fq-ans { animation: fq-fade .2s ease-out both; }
.fq-fb { animation: fq-up .18s ease-out both; }
@keyframes fq-in { from { opacity: 0; transform: translateY(8px) scale(.985); } }
@keyframes fq-fade { from { opacity: 0; } }
@keyframes fq-up { from { opacity: 0; transform: translateY(6px); } }
.fq-ans.is-right { animation: fq-pop .26s ease-out; }
@keyframes fq-pop { 40% { transform: scale(1.02); } }
.fq-ans.is-wrong { animation: fq-nudge .3s ease-out; }
@keyframes fq-nudge { 25% { transform: translateX(-3px); } 60% { transform: translateX(3px); } }
/* side by side when the frame is wide and low */
.fq-side .fq-stage { grid-template-columns: minmax(0, 1.2fr) minmax(280px, .8fr); grid-template-rows: minmax(0, 1fr) auto; column-gap: 24px; column-gap: clamp(16px, 3cqw, 36px); max-width: 1280px; }
.fq-side .fq-fbox { grid-row: 1 / span 2; }
.fq-side .fq-ans-grid { grid-template-columns: minmax(0, 1fr); align-self: center; align-self: safe center; }
.fq-side .fq-foot { grid-column: 2; }
.fq-narrow .fq-ans-grid { grid-template-columns: minmax(0, 1fr); gap: 8px; }
.fq-narrow .fq-ans { min-height: 52px; font-size: 16px; }
.fq-narrow .fq-st small, .fq-narrow .fq-hud > [data-a="sound"] { display: none; }
.fq-narrow .fq-hs { gap: 4px; }
.fq-narrow .fq-st { padding: 0 7px; gap: 4px; height: 34px; }
.fq-narrow .fq-st svg { width: 14px; height: 14px; }
.fq-narrow .fq-hud { gap: 8px; }
.fq-narrow .fq-next { min-width: 0; padding: 0 16px; }
.fq-short .fq-ans { min-height: 48px; font-size: 16px; }
.fq-short .fq-ans kbd { width: 26px; height: 26px; }
.fq-short .fq-foot { min-height: 64px; }
.fq-short .fq-fb { padding-top: 6px; padding-bottom: 6px; }
.fq-short .fq-fb .fq-btn { min-height: 44px; }
.fq-short .fq-hud { padding-top: 6px; padding-bottom: 6px; }
.fq-short .fq-qn b { font-size: 22px; }
.fq-short .fq-stage { gap: 10px; }
/* very low frames (a phone held across): everything a little tighter, the capital is left out */
.fq-xshort .fq-hud { padding-top: 4px; padding-bottom: 4px; }
.fq-xshort .fq-hud .fq-ib { width: 38px; height: 38px; }
.fq-xshort .fq-st { height: 32px; }
.fq-xshort .fq-qn b { font-size: 20px; }
.fq-xshort .fq-stage { padding-top: 8px; padding-bottom: 8px; gap: 8px; }
.fq-xshort .fq-ans-grid { gap: 6px; }
.fq-xshort .fq-ans { min-height: 40px; font-size: 15px; padding: 4px 10px 4px 8px; border-radius: 11px; gap: 10px; }
.fq-xshort .fq-ans kbd { width: 24px; height: 24px; font-size: 12px; }
.fq-xshort .fq-foot { min-height: 52px; }
.fq-xshort .fq-fb { padding: 6px 6px 6px 12px; gap: 8px; }
.fq-xshort .fq-fbt strong { font-size: 14px; }
.fq-xshort .fq-fbt small { display: none; }
.fq-xshort .fq-fb .fq-btn { min-height: 40px; font-size: 19px; padding: 0 14px; min-width: 0; }
.fq-tiny .fq-qn span { display: none; }
.fq-tiny .fq-head { gap: 8px; }
.fq-tiny .fq-head h2 { font-size: 24px; }
.fq-tiny .fq-seg { padding: 3px; gap: 2px; }
.fq-tiny .fq-seg button { min-height: 34px; padding: 0 9px; }
.fq-short .fq-fcf { height: 180px; height: clamp(100px, 24cqh, 210px); }
.fq-short .fq-fcb { min-height: 76px; padding-top: 8px; padding-bottom: 10px; }
.fq-short .fq-fcacts .fq-btn { min-height: 48px; }
/* flash cards on a low frame: flag and name side by side */
.fq-xshort .fq-fc, .fq-xshort .fq-fctop, .fq-xshort .fq-fcacts { width: min(100%, 760px); }
.fq-xshort .fq-fc { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); grid-template-rows: auto; }
.fq-xshort .fq-fcf { height: 150px; --fi: 16px; }
.fq-xshort .fq-fcb { border-top: 0; border-left: 1px solid var(--line); min-height: 0; }
.fq-xshort .fq-fcwrap { gap: 10px; }
.fq-xshort .fq-fcacts .fq-btn { min-height: 44px; }

/* ---------- results ---------- */
.fq-res .fq-in { max-width: 980px; gap: 16px; min-height: 100%; align-content: start; align-content: safe center; }
.fq-rtop { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 20px 26px; align-items: center; }
.fq-ring { --p: 0; width: 150px; width: clamp(124px, 22cqmin, 172px); aspect-ratio: 1; border-radius: 50%; display: grid; place-items: center; align-content: center; gap: 2px;
  background: radial-gradient(closest-side, #101a2b 78%, transparent 79% 100%), conic-gradient(var(--rc, var(--good)) calc(var(--p) * 1%), rgba(255,255,255,.1) 0); }
.fq-ring b { font: 900 44px/1 var(--fd); font-size: clamp(36px, 6cqmin, 50px); font-variant-numeric: tabular-nums; }
.fq-ring span { font-size: 12px; color: var(--fg2); font-weight: 650; }
.fq-rtext { display: grid; gap: 8px; min-width: 0; }
.fq-rtext h2 { font-size: 48px; font-size: clamp(36px, 6.5cqmin, 60px); }
.fq-rtext p { margin: 0; color: var(--fg2); font-size: 16px; }
.fq-tag { justify-self: start; display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 12px; border-radius: 999px; background: var(--acc); color: var(--ink); font-weight: 800; font-size: 13px; }
.fq-tag svg { width: 16px; height: 16px; }
.fq-tag.soft { background: rgba(255,255,255,.1); color: var(--fg); }
.fq-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.fq-kpi { display: grid; gap: 4px; padding: 14px; border-radius: 14px; background: rgba(18,27,44,.9); border: 1px solid var(--line); min-width: 0; }
.fq-kpi span { font: 700 11px/1.2 'Archivo', sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--fg3); }
.fq-kpi b { font: 900 34px/1 var(--fd); font-variant-numeric: tabular-nums; }
.fq-kpi small { color: var(--fg2); font-size: 12px; }
.fq-kpi.ok b { color: var(--good); } .fq-kpi.no b { color: var(--bad); }
.fq-acts { display: flex; flex-wrap: wrap; gap: 10px; }
.fq-acts .fq-main { flex: 1 1 220px; }
.fq-acts .fq-btn:not(.fq-main) { flex: 1 1 160px; }
.fq-wlist { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
.fq-wlist li { display: grid; grid-template-columns: 66px minmax(0, 1fr); gap: 12px; align-items: center; padding: 8px 12px 8px 8px; border-radius: 12px; background: rgba(255,255,255,.03); border: 1px solid var(--line); }
.fq-wlist .fq-wf { position: relative; height: 44px; }
.fq-wlist strong { display: block; font-size: 15px; }
.fq-wlist small { color: var(--fg2); font-size: 12.5px; }
.fq-wlist small s { color: var(--bad); text-decoration-thickness: 1px; }
.fq-allright { margin: 0; color: var(--good); font-weight: 700; }

/* ---------- learning: overview ---------- */
.fq-learn .fq-in { max-width: 1240px; gap: 14px; }
.fq-tools { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.fq-search { position: relative; flex: 1 1 260px; min-width: 0; }
.fq-search svg { position: absolute; left: 13px; top: 12px; color: var(--fg3); width: 18px; height: 18px; }
.fq-search input { width: 100%; height: 44px; border-radius: 12px; border: 1px solid var(--line); background: var(--panel); color: var(--fg); padding: 0 14px 0 40px; font: 500 16px 'Archivo', sans-serif; }
.fq-search input:focus { outline: none; border-color: var(--acc); }
.fq-search input::placeholder { color: var(--fg3); }
.fq-sel { height: 44px; border-radius: 12px; border: 1px solid var(--line); background: var(--panel); color: var(--fg); padding: 0 12px; font: 600 15px 'Archivo', sans-serif; max-width: 100%; }
.fq-count { margin: 0; color: var(--fg3); font-size: 13px; }
.fq-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(178px, 1fr)); gap: 12px; }
.fq-card { display: grid; grid-template-rows: auto 1fr; text-align: left; padding: 0; border-radius: 14px; overflow: hidden; border: 1px solid var(--line); background: rgba(18,27,44,.92); transition: border-color .15s, transform .15s, background .15s; min-width: 0; }
.fq-card:hover { border-color: var(--line2); background: var(--panel2); transform: translateY(-2px); }
.fq-cf { position: relative; aspect-ratio: 3 / 2; --fi: 14px; background: linear-gradient(180deg, rgba(255,255,255,.05), rgba(255,255,255,.015)); border-bottom: 1px solid var(--line); }
.fq-cb { display: grid; gap: 3px; padding: 10px 12px 12px; align-content: start; min-width: 0; }
.fq-cb strong { font-size: 15.5px; line-height: 1.25; }
.fq-cb span { font-size: 13px; color: var(--fg2); line-height: 1.3; }
.fq-cb .fq-lv { margin-top: 6px; font-size: 11.5px; gap: 5px; white-space: normal; }
.fq-cb .fq-steps i { width: 10px; }
.fq-empty { padding: 30px 10px; text-align: center; color: var(--fg2); }

/* ---------- learning: flash cards ---------- */
.fq-fcwrap { display: grid; gap: 14px; justify-items: center; }
.fq-fctop { width: min(100%, 640px); display: grid; gap: 8px; }
.fq-fctop div { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; color: var(--fg2); font-variant-numeric: tabular-nums; }
.fq-fc { width: min(100%, 640px); display: grid; grid-template-rows: auto auto; gap: 0; padding: 0; border-radius: 20px; overflow: hidden; border: 1px solid var(--line2); background: linear-gradient(180deg, #17233a, #101827); text-align: center; box-shadow: 0 24px 60px rgba(0,0,0,.35); }
.fq-fcf { position: relative; height: 260px; height: clamp(140px, 38cqh, 330px); --fi: 24px; --fi: clamp(14px, 4cqh, 34px); }
.fq-fcf .fq-flagimg { filter: drop-shadow(0 0 .7px rgba(255,255,255,.6)) drop-shadow(0 12px 26px rgba(0,0,0,.45)); }
.fq-fcb { min-height: 96px; display: grid; place-items: center; padding: 12px 18px 16px; border-top: 1px solid var(--line); background: rgba(8,13,21,.5); }
.fq-fcb .fq-tap { color: var(--fg3); font-weight: 650; display: inline-flex; align-items: center; gap: 8px; }
.fq-fcb .fq-sol { display: grid; gap: 4px; animation: fq-up .2s ease-out both; }
.fq-fcb .fq-sol strong { font: 900 36px/1 var(--fd); font-size: clamp(28px, 5cqmin, 42px); text-transform: uppercase; }
.fq-fcb .fq-sol span { color: var(--fg2); font-size: 14px; }
.fq-fcacts { width: min(100%, 640px); display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.fq-fcacts .fq-btn { min-height: 54px; }
.fq-fcacts .fq-btn kbd { font: 700 12px system-ui, -apple-system, 'Segoe UI', sans-serif; padding: 1px 5px; border-radius: 5px; border: 1px solid currentColor; opacity: .6; }
.fq-btn.fq-know { background: rgba(63,209,139,.16); border-color: rgba(63,209,139,.55); }
.fq-btn.fq-know:hover { background: rgba(63,209,139,.26); }
.fq-btn.fq-again { background: rgba(240,163,58,.14); border-color: rgba(240,163,58,.5); }
.fq-btn.fq-again:hover { background: rgba(240,163,58,.24); }
.fq-fcdone { width: min(100%, 640px); text-align: center; }
.fq-fcdone p { margin: 0; color: var(--fg2); }

/* ---------- statistics ---------- */
.fq-stats .fq-in { max-width: 1080px; gap: 14px; }
.fq-s2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
.fq-big { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.fq-big b { font: 900 64px/.9 var(--fd); font-variant-numeric: tabular-nums; }
.fq-big span { color: var(--fg2); font-weight: 600; }
.fq-kv { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.fq-kv div { display: grid; gap: 3px; padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,.04); min-width: 0; }
.fq-kv span { font-size: 12px; color: var(--fg3); font-weight: 650; }
.fq-kv b { font: 900 26px/1 var(--fd); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fq-conts { display: grid; gap: 12px; }
.fq-cont { display: grid; grid-template-columns: 130px minmax(0, 1fr) 150px; gap: 14px; align-items: center; }
.fq-cont strong { font-size: 15px; }
.fq-cont span { font-size: 13px; color: var(--fg2); text-align: right; font-variant-numeric: tabular-nums; }
.fq-cont span b { color: var(--fg); }
.fq-rows { display: grid; gap: 2px; }
.fq-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 8px 10px; border-radius: 9px; font-size: 14px; font-variant-numeric: tabular-nums; }
.fq-row:nth-child(odd) { background: rgba(255,255,255,.035); }
.fq-row span:last-child { color: var(--fg2); text-align: right; white-space: nowrap; }
.fq-row b { color: var(--fg); }
.fq-hard { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
.fq-hard button { display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: 10px; align-items: center; padding: 8px 10px 8px 8px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,.03); text-align: left; }
.fq-hard button:hover { background: var(--panel2); }
.fq-hard .fq-wf { position: relative; height: 36px; }
.fq-hard strong { display: block; font-size: 14px; }
.fq-hard small { color: var(--fg2); font-size: 12px; }
.fq-note { margin: 0; font-size: 13px; color: var(--fg2); }

/* ---------- dialogs and messages ---------- */
.fq-modal { position: absolute; inset: 0; z-index: 10; display: grid; place-items: center; padding: var(--pad); background: rgba(5,9,16,.72); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); animation: fq-fade .15s ease-out both; overflow: auto; }
.fq-dlg { position: relative; width: min(460px, 100%); display: grid; gap: 14px; padding: 22px; border-radius: 20px; background: linear-gradient(180deg, #1a2640, #121b2c); border: 1px solid var(--line2); box-shadow: 0 30px 80px rgba(0,0,0,.55); animation: fq-up .2s ease-out both; }
.fq-dlg h3 { margin: 0; font: 900 34px/1 var(--fd); font-size: clamp(28px, 5cqmin, 40px); text-transform: uppercase; }
.fq-dlg p { margin: 0; color: var(--fg2); }
.fq-dlg .fq-x { position: absolute; right: 12px; top: 12px; }
.fq-dlg .fq-btns { display: grid; gap: 8px; }
.fq-dflag { position: relative; height: 180px; height: clamp(110px, 26cqh, 210px); --fi: 6px; }
.fq-dlg dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 7px 16px; margin: 0; font-size: 14px; }
.fq-dlg dt { color: var(--fg3); }
.fq-dlg dd { margin: 0; }
.fq-toast { position: absolute; left: 50%; top: 12px; z-index: 20; transform: translate(-50%, -16px); opacity: 0; pointer-events: none; transition: opacity .25s, transform .25s;
  display: flex; align-items: center; gap: 10px; max-width: calc(100% - 24px); padding: 10px 16px; border-radius: 12px; background: var(--fg); color: var(--bg); font-weight: 700; box-shadow: 0 12px 30px rgba(0,0,0,.4); }
.fq-toast.on { opacity: 1; transform: translate(-50%, 0); }
.fq-toast svg { width: 18px; height: 18px; }
.fq-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* ---------- small frames ---------- */
.fq-narrow .fq-tiles { grid-template-columns: minmax(0, 1fr); }
.fq-narrow .fq-tile { min-height: 72px; padding: 12px 14px; }
.fq-narrow .fq-tile strong { font-size: 22px; }
.fq-narrow .fq-mosaic div { grid-template-columns: repeat(7, 1fr); }
.fq-narrow .fq-diffs { grid-template-columns: minmax(0, 1fr); }
.fq-narrow .fq-go .fq-main { width: 100%; }
.fq-narrow .fq-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.fq-narrow .fq-kpis .fq-kpi:last-child { grid-column: span 2; }
.fq-narrow .fq-rtop { grid-template-columns: minmax(0, 1fr); justify-items: center; text-align: center; }
.fq-narrow .fq-rtop .fq-tag { justify-self: center; }
.fq-narrow .fq-s2 { grid-template-columns: minmax(0, 1fr); }
.fq-narrow .fq-kv { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.fq-narrow .fq-cont { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; }
.fq-narrow .fq-cont .fq-bar4 { grid-column: 1 / -1; grid-row: 2; }
.fq-narrow .fq-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.fq-narrow .fq-cf { --fi: 10px; }
.fq-narrow .fq-cb { padding: 8px 10px 10px; }
.fq-narrow .fq-chips.fq-scroll { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 calc(var(--pad) * -1); padding: 0 var(--pad); }
.fq-narrow .fq-chips.fq-scroll::-webkit-scrollbar { display: none; }
.fq-narrow .fq-head h2 { font-size: 30px; }
.fq-narrow .fq-tools { flex-wrap: nowrap; gap: 8px; }
.fq-narrow .fq-search { flex: 1 1 auto; }
.fq-narrow .fq-sel { flex: 0 1 44%; min-width: 0; font-size: 14px; padding: 0 8px; }
.fq-narrow .fq-fcf { height: 200px; height: clamp(120px, 30cqh, 260px); }
.fq-narrow .fq-fcb { min-height: 84px; }
.fq-narrow .fq-seg button span { display: none; }
.fq-mid .fq-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (prefers-reduced-motion: reduce) { .fq *, .fq *::before, .fq *::after { animation-duration: .01s !important; transition-duration: .01s !important; } }
`;
