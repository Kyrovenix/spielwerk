// Markup and styles of the racing game, scoped under .pr so they live next to the site.
export const css = `  .pr { position: absolute; inset: 0; overflow: hidden; container: pr / size; isolation: isolate; text-align: left; line-height: normal; }
  .pr {
    /* Spielwerk's dark glass (shared/ui/theme.js) with PolyRush's own blue and its italic display type */
    --ink: #f2f6fc;
    --ink-2: #c3cfe2;
    --ink-3: #8394b0;
    --paper: rgba(12, 20, 36, 0.84);
    --paper-2: rgba(255, 255, 255, 0.07);
    --paper-3: rgba(255, 255, 255, 0.11);
    --paper-hi: rgba(255, 255, 255, 0.15);
    --line: rgba(255, 255, 255, 0.14);
    --accent: #3d6bff;
    --accent-2: #2f5bf0;
    --signal: #ffd23a;
    --good: #3fd18b;
    --bad: #ff6a5a;
    --ahead: #49b6ff;
    --hud: #ffffff;
    --hud-shade: rgba(4, 9, 22, 0.62);
    --scrim: rgba(5, 9, 18, 0.55);
    --shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
    --f-display: 'Saira', 'Arial Narrow', 'Segoe UI', system-ui, sans-serif;
    --f-body: var(--swg-font, 'Archivo', 'Segoe UI', system-ui, -apple-system, sans-serif);
    color-scheme: dark;
  }
  .pr [hidden] { display: none !important; }
  .pr {
    margin: 0; overflow: hidden; background: #0c1424; color: var(--ink);
    font-family: var(--f-body); font-size: 15px; -webkit-font-smoothing: antialiased;
  }
  .pr #stage { position: absolute; inset: 0; }
  .pr #stage canvas { display: block; width: 100%; height: 100%; }
  .pr button { font: inherit; color: inherit; }
  .pr kbd {
    display: inline-block; min-width: 1.6em; padding: 1px 6px; border-radius: 6px; text-align: center;
    background: var(--paper-3); border: 1px solid rgba(255,255,255,.24); border-bottom-width: 2px;
    font: 700 12px/1.5 var(--f-body); color: var(--ink);
  }
  .pr .display {
    font-family: var(--f-display); font-stretch: 75%; font-style: italic; font-weight: 850;
    text-transform: uppercase; letter-spacing: 0.005em; line-height: 0.92;
  }
  .pr .muted { color: var(--ink-2); }
  .pr .eyebrow { font: 700 11px/1 var(--f-body); letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-3); }
  .pr .screen {
    position: absolute; inset: 0; display: flex; pointer-events: none; overflow-y: auto;
    padding-left: max(16px, env(safe-area-inset-left, 0px));
    padding-right: max(16px, env(safe-area-inset-right, 0px));
    padding-block: max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-bottom, 0px));
  }
  .pr .screen.dim { background: var(--scrim); pointer-events: auto; }
  .pr .card {
    pointer-events: auto; color: var(--ink); border-radius: 22px; box-shadow: var(--shadow); border: 1px solid rgba(255,255,255,.12);
    background: linear-gradient(180deg, rgba(26, 38, 62, 0.9), rgba(12, 20, 36, 0.92));
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  }
  /* a thin blue edge on the left: the "fast" detail that stays from the old look */
  .pr .menu-card, .pr .pause-card, .pr .finish-card { box-shadow: var(--shadow), inset 4px 0 0 var(--accent); }
  .pr .btn {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;
    border: 1px solid var(--line); border-radius: 14px; padding: 13px 16px; background: var(--paper-2); color: var(--ink);
    font-weight: 700; font-size: 16px; text-align: left; cursor: pointer;
    transition: transform 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
  }
  .pr .btn:hover { background: var(--paper-hi); border-color: rgba(255,255,255,.26); transform: translateX(3px); }
  .pr .btn:focus-visible, .pr .tcard:focus-visible, .pr .seg button:focus-visible, .pr .swatch:focus-visible, .pr input:focus-visible {
    outline: 3px solid var(--signal); outline-offset: 2px;
  }
  .pr .btn.primary { background: linear-gradient(100deg, var(--accent), #5a86ff); color: #fff; border-color: transparent; box-shadow: 0 8px 24px rgba(61,107,255,.35); }
  .pr .btn.primary:hover { background: linear-gradient(100deg, var(--accent-2), #4f7cff); }
  .pr .btn.primary .lbl { font-family: var(--f-display); font-stretch: 75%; font-style: italic; font-weight: 850; text-transform: uppercase; font-size: 26px; line-height: 1; }
  .pr .btn small { font-weight: 500; font-size: 13px; opacity: 0.8; }
  .pr .btn.ghost { background: transparent; width: auto; padding: 8px 10px; }
  .pr .btn.ghost { border-color: transparent; }
  .pr .btn.ghost:hover { background: var(--paper-2); transform: none; }
  .pr .btn.inline { width: auto; }
  .pr .row { display: flex; gap: 10px; flex-wrap: wrap; }
  .pr .row > .btn { flex: 1 1 140px; }
  .pr .logo { font-size: clamp(54px, 9cqw, 76px); color: var(--ink); }
  .pr .logo b { color: var(--accent); font-weight: inherit; }
  .pr .logo::after { content: ''; display: block; height: 7px; width: 42%; margin-top: 12px; background: var(--signal); transform: skewX(-24deg); transform-origin: left; }
  .pr .menu-card { width: min(410px, 100%); margin-left: clamp(0px, 6cqw, 96px); margin-block: auto; padding: 28px; display: grid; gap: 18px; }
  .pr .tag { margin: -4px 0 0; color: var(--ink-2); line-height: 1.45; max-width: 34ch; }
  .pr .player-chip {
    display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; border: 1px dashed rgba(255,255,255,.22);
    background: transparent; cursor: pointer; text-align: left;
  }
  .pr .player-chip:hover { border-color: var(--accent); }
  .pr .player-chip .name { font-weight: 750; font-size: 17px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pr .player-chip .edit { font-size: 13px; color: var(--accent); font-weight: 650; }
  .pr .avatar { width: 32px; height: 32px; border-radius: 8px; background: var(--car, var(--accent)); display: grid; place-items: center; color: #fff; font-weight: 800; transform: skewX(-8deg); }
  .pr .menu-nav { display: grid; gap: 8px; }
  .pr .medal-sum { display: flex; gap: 14px; flex-wrap: wrap; font-variant-numeric: tabular-nums; font-weight: 650; }
  .pr .medal-sum span { display: inline-flex; align-items: center; gap: 6px; }
  .pr .keys { margin: 0; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; font-size: 13px; color: var(--ink-2); }
  .pr .lb-status { margin: 0; display: flex; gap: 8px; align-items: flex-start; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
  .pr .lb-status::before { content: ''; flex: none; width: 9px; height: 9px; margin-top: 5px; border-radius: 50%; background: var(--st, var(--ink-3)); }
  .pr .lb-status.ok { --st: var(--good); }
  .pr .lb-status.warn { --st: var(--signal); }
  .pr .lb-status.off { --st: var(--bad); }
  .pr .tag-local { font-size: 11px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.06em; }
  .pr .touch-note { margin: 0; padding: 10px 12px; border-radius: 12px; background: rgba(255,210,58,.12); border: 1px solid rgba(255,210,58,.35); color: #ffe7a0; font-size: 13px; line-height: 1.4; }
  .pr .medal { width: 14px; height: 14px; border-radius: 50%; background: var(--c, var(--line)); box-shadow: inset 0 -2px 0 rgba(0,0,0,.22); flex: none; display: inline-block; }
  .pr .medal.lg { width: 34px; height: 34px; }
  .pr .medal.empty { background: transparent; border: 2px dashed rgba(255,255,255,.3); box-shadow: none; }
  .pr .tracks-wrap { width: 100%; max-width: 1240px; margin: 0 auto auto; display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  @container pr (max-width: 880px) {
    .pr .tracks-wrap { grid-template-columns: minmax(0, 1fr); }
  }
  .pr .tracks-card, .pr .detail-card { padding: 20px; min-width: 0; }
  .pr .card-head { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
  .pr .card-head h2 { margin: 0; font-size: 34px; flex: 1; }
  .pr .track-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 10px; }
  .pr .tcard {
    position: relative; display: grid; gap: 6px; padding: 12px; border-radius: 14px; text-align: left; cursor: pointer; color: var(--ink);
    background: var(--paper-2); border: 2px solid var(--line); transition: transform 0.12s ease, border-color 0.12s ease, background-color .12s ease;
  }
  .pr .tcard:hover:not([disabled]) { transform: translateY(-2px); background: var(--paper-3); }
  .pr .tcard.sel { border-color: var(--accent); }
  .pr .tcard[disabled] { cursor: not-allowed; opacity: 0.55; }
  .pr .tcard .top { display: flex; align-items: center; justify-content: space-between; }
  .pr .tnum { font-size: 30px; color: var(--ink); }
  .pr .tname { font-weight: 700; font-size: 15px; line-height: 1.2; min-height: 2.4em; }
  .pr .tpb { font-variant-numeric: tabular-nums; font-size: 13px; color: var(--ink-2); }
  .pr .diff { display: flex; gap: 3px; align-items: center; }
  .pr .diff i { width: 13px; height: 5px; background: rgba(255,255,255,.2); transform: skewX(-24deg); }
  .pr .diff i.on { background: var(--dc); }
  .pr .lock { position: absolute; inset: 0; display: grid; place-items: center; font-size: 13px; font-weight: 700; color: var(--ink-2); }
  .pr .detail-card { display: grid; gap: 16px; position: sticky; top: 0; }
  .pr .d-name { font-size: 44px; margin: 4px 0 0; }
  .pr .d-desc { margin: 0; color: var(--ink-2); line-height: 1.5; }
  .pr .chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 99px; font-weight: 700; font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; color: #fff; background: var(--dc); }
  .pr .medal-list { display: grid; gap: 6px; }
  .pr .mrow { display: flex; align-items: center; gap: 10px; font-variant-numeric: tabular-nums; }
  .pr .mrow .t { margin-left: auto; font-weight: 650; }
  .pr .mrow.got { font-weight: 750; }
  .pr .pb-line { display: flex; justify-content: space-between; align-items: baseline; padding: 10px 12px; background: var(--paper-2); border-radius: 12px; font-variant-numeric: tabular-nums; }
  .pr .pb-line strong { font-size: 20px; }
  .pr .lb { display: grid; gap: 2px; max-height: 260px; overflow-y: auto; }
  .pr .lb-row { display: grid; grid-template-columns: 2.2em minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 6px 8px; border-radius: 8px; font-variant-numeric: tabular-nums; }
  .pr .lb-row:nth-child(odd) { background: rgba(255,255,255,0.035); }
  .pr .lb-row.me { background: rgba(61,107,255,.22); font-weight: 750; }
  .pr .lb-row .rk { font-weight: 800; color: var(--ink-3); }
  .pr .lb-row .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pr .lb-empty { color: var(--ink-2); font-size: 14px; padding: 6px 0; }
  .pr .lb-src { font-size: 12px; color: var(--ink-3); line-height: 1.4; margin: 0; }
  .pr .settings-card { width: min(560px, 100%); padding: 24px; display: grid; gap: 18px; margin: auto; }
  .pr .set { display: grid; gap: 8px; }
  .pr .set > label, .pr .set > .lbl { font-weight: 700; }
  .pr .seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; background: var(--paper-2); border: 1px solid var(--line); border-radius: 12px; }
  .pr .seg button { border: 0; border-radius: 9px; padding: 9px 6px; background: transparent; cursor: pointer; font-weight: 650; color: var(--ink-2); }
  .pr .seg button[aria-pressed="true"] { background: var(--accent); box-shadow: 0 2px 8px rgba(0,0,0,.25); color: #fff; }
  .pr .hint { font-size: 13px; color: var(--ink-2); margin: 0; line-height: 1.45; }
  .pr input[type="range"] { width: 100%; accent-color: var(--accent); }
  .pr .check { display: flex; align-items: center; gap: 10px; font-weight: 600; cursor: pointer; }
  .pr .check input { width: 18px; height: 18px; accent-color: var(--accent); }
  .pr .swatches { display: flex; gap: 8px; flex-wrap: wrap; }
  .pr .swatch { width: 34px; height: 34px; border-radius: 9px; border: 3px solid transparent; background: var(--c); cursor: pointer; transform: skewX(-8deg); }
  .pr .swatch[aria-pressed="true"] { border-color: #fff; }
  .pr .text-in { width: 100%; box-sizing: border-box; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--paper-2); font: 600 16px var(--f-body); color: var(--ink); }
  .pr #hud { position: absolute; inset: 0; pointer-events: none; color: var(--hud); text-shadow: 0 2px 10px var(--hud-shade), 0 0 2px var(--hud-shade); }
  .pr .hud-time {
    position: absolute; left: 50%; transform: translateX(-50%); top: max(12px, env(safe-area-inset-top, 0px));
    font-size: clamp(36px, 5.4cqw, 58px); font-variant-numeric: tabular-nums; text-align: center;
  }
  .pr .hud-split { position: absolute; left: 50%; transform: translateX(-50%); top: calc(max(12px, env(safe-area-inset-top, 0px)) + clamp(44px, 6cqw, 64px)); font: 800 italic 22px var(--f-display); font-stretch: 80%; font-variant-numeric: tabular-nums; opacity: 0; transition: opacity .2s; }
  .pr .hud-split.show { opacity: 1; }
  .pr .hud-split.ahead { color: var(--ahead); }
  .pr .hud-split.behind { color: #ff6b5c; }
  .pr .hud-tl { position: absolute; top: max(14px, env(safe-area-inset-top, 0px)); left: max(16px, env(safe-area-inset-left, 0px)); display: flex; gap: 12px; align-items: flex-start; }
  .pr .hud-tl-text { display: grid; gap: 4px; }
  .pr .hud-btn {
    pointer-events: auto; flex: none; width: 46px; height: 46px; border: 0; border-radius: 12px; cursor: pointer;
    display: flex; align-items: center; justify-content: center; gap: 6px;
    background: rgba(6, 12, 28, 0.5); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.18);
  }
  .pr .hud-btn i { display: block; width: 6px; height: 18px; border-radius: 2px; background: #fff; }
  .pr .hud-btn:hover { background: rgba(6, 12, 28, 0.7); }
  .pr .hud-btn:focus-visible { outline: 3px solid var(--signal); outline-offset: 2px; }
  .pr .hud-tl .nm { font-size: 22px; }
  .pr .hud-cp { font: 700 15px var(--f-body); }
  .pr .hud-tr { position: absolute; top: max(14px, env(safe-area-inset-top, 0px)); right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 4px; justify-items: end; font-variant-numeric: tabular-nums; font-weight: 700; }
  .pr .hud-target { display: flex; align-items: center; gap: 8px; font-size: 15px; }
  .pr .hud-fps { font-size: 12px; opacity: 0.8; }
  .pr .hud-speed { position: absolute; right: max(18px, env(safe-area-inset-right, 0px)); bottom: max(14px, env(safe-area-inset-bottom, 0px)); text-align: right; }
  .pr .hud-speed .v { font-size: clamp(48px, 7cqw, 80px); font-variant-numeric: tabular-nums; }
  .pr .hud-speed .u { font: 700 13px var(--f-body); letter-spacing: 0.14em; opacity: 0.85; }
  .pr .speedbar { width: 170px; height: 6px; margin-left: auto; background: rgba(255,255,255,0.25); transform: skewX(-24deg); overflow: hidden; }
  .pr .speedbar i { display: block; height: 100%; width: 0; background: var(--signal); }
  .pr #minimap { position: absolute; left: max(16px, env(safe-area-inset-left, 0px)); bottom: max(16px, env(safe-area-inset-bottom, 0px)); width: 170px; height: 170px; border-radius: 14px; background: rgba(6, 12, 28, 0.38); }
  .pr .hud-hint { position: absolute; left: 50%; bottom: max(26px, env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); display: flex; gap: 8px 14px; align-items: center; flex-wrap: wrap; justify-content: center; font-weight: 650; font-size: 15px; width: max-content; max-width: calc(100% - 32px); }
  .pr .hud-hint kbd { text-shadow: none; }
  .pr .hud-msg { position: absolute; left: 50%; top: 34%; transform: translateX(-50%); font-size: clamp(30px, 5cqw, 48px); white-space: nowrap; opacity: 0; transition: opacity .25s; }
  .pr .hud-msg.show { opacity: 1; }
  @container pr (max-width: 640px) {
    .pr #minimap { width: 110px; height: 110px; }
    .pr .hud-tr .hud-target { font-size: 13px; }
    .pr .hud-tl .nm { font-size: 17px; }
  }
  .pr .pause-card { width: min(380px, 100%); padding: 24px; display: grid; gap: 10px; margin: auto; }
  .pr .pause-card h2 { margin: 0 0 8px; font-size: 40px; }
  .pr .finish-card { width: min(520px, 100%); padding: 26px; display: grid; gap: 16px; margin: auto; }
  .pr .f-top { display: flex; align-items: center; gap: 14px; }
  .pr .f-time { font-size: clamp(52px, 10cqw, 76px); font-variant-numeric: tabular-nums; }
  .pr .f-sub { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; font-weight: 650; }
  .pr .pill { padding: 4px 10px; border-radius: 99px; font-size: 13px; font-weight: 750; background: var(--paper-3); }
  .pr .pill.good { background: rgba(63,209,139,.2); color: #8ff0c0; }
  .pr .pill.bad { background: rgba(255,106,90,.2); color: #ffb0a6; }
  .pr .pill.new { background: var(--signal); color: #3b2c00; }
  .pr .name-card { width: min(420px, 100%); padding: 26px; display: grid; gap: 14px; margin: auto; }
  .pr .name-card h2 { margin: 0; font-size: 38px; }
  .pr #boot { position: absolute; inset: 0; display: grid; place-items: center; background: #0c1424; color: #fff; z-index: 10; text-align: center; padding-inline: 16px; }
  .pr #boot .logo { color: #fff; }
  .pr #boot p { color: #aab6cc; }
  .pr #toast { position: absolute; left: 50%; bottom: max(24px, env(safe-area-inset-bottom, 0px)); transform: translate(-50%, 20px); background: rgba(10,16,30,.92); border: 1px solid var(--line); color: #fff; padding: 10px 16px; border-radius: 14px; font-weight: 600; opacity: 0; pointer-events: none; transition: opacity .2s, transform .2s; z-index: 20; max-width: calc(100% - 32px); }
  .pr #toast.show { opacity: 1; transform: translate(-50%, 0); }
  .pr .btn.sm { padding: 8px 10px; font-size: 14px; width: auto; flex: 1 1 auto; justify-content: center; }
  .pr .btn.danger { color: #ffb0a6; }
  .pr .btn.danger:hover { background: rgba(255,106,90,.16); border-color: rgba(255,106,90,.5); }
  .pr .btn[disabled] { opacity: 0.45; cursor: not-allowed; transform: none; }
  .pr .btn .sub { display: block; font-weight: 500; font-size: 13px; color: var(--ink-2); margin-top: 2px; }
  .pr .btn.daily { background: rgba(255,210,58,.12); border-color: rgba(255,210,58,.4); }
  .pr .btn.daily:hover { background: rgba(255,210,58,.2); }
  .pr .btn.daily .sub { color: #ffe7a0; }
  .pr .menu-nav .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @container pr (max-width: 380px) {
    .pr .menu-nav .row2 { grid-template-columns: 1fr; }
  }
  .pr .tabs { display: flex; gap: 4px; padding: 4px; background: var(--paper-2); border: 1px solid var(--line); border-radius: 12px; margin-bottom: 12px; }
  .pr .tabs button { flex: 1; border: 0; border-radius: 9px; padding: 9px 6px; background: transparent; cursor: pointer; font-weight: 700; color: var(--ink-2); }
  .pr .tabs button[aria-selected="true"] { background: var(--accent); box-shadow: 0 2px 8px rgba(0,0,0,.25); color: #fff; }
  .pr .tabs button:focus-visible { outline: 3px solid var(--signal); outline-offset: 2px; }
  .pr .custom-actions { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
  .pr .custom-actions .btn { flex: 1 1 160px; }
  .pr .empty { grid-column: 1 / -1; color: var(--ink-2); line-height: 1.5; margin: 6px 0; }
  .pr .tbadge { font: 800 12px/1 var(--f-body); letter-spacing: .08em; text-transform: uppercase; background: var(--signal); color: #201800; padding: 5px 8px; border-radius: 6px; }
  .pr .tswatch { width: 30px; height: 22px; border-radius: 6px; background: linear-gradient(180deg, var(--a) 0 50%, var(--b) 50% 100%); transform: skewX(-8deg); }
  .pr .tcard.daily { background: rgba(255,210,58,.1); border-color: rgba(255,210,58,.35); }
  .pr .d-extra { display: grid; gap: 6px; }
  .pr .pb-line.ideal { background: rgba(168,110,255,.16); }
  .pr .pb-line.ideal strong { color: #cfa8ff; font-size: 17px; }
  .pr .ideal-line strong { color: #cfa8ff; }
  .pr .hud-delta { position: absolute; left: 50%; transform: translateX(-50%); top: calc(max(12px, env(safe-area-inset-top, 0px)) + clamp(44px, 6cqw, 64px) + 30px); font: 750 16px var(--f-body); font-variant-numeric: tabular-nums; opacity: 0; transition: opacity .3s; padding: 2px 9px; border-radius: 6px; background: rgba(6,12,28,.35); text-shadow: none; }
  .pr .hud-delta.show { opacity: 0.95; }
  .pr[data-screen="finish"] .hud-delta, .pr[data-screen="finish"] .hud-split { opacity: 0; }
  .pr .hud-delta.ahead { color: #8fd8ff; }
  .pr .hud-delta.behind { color: #ffa196; }
  .pr table.sectors { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; font-size: 14px; }
  .pr .sectors th, .pr .sectors td { padding: 5px 8px; text-align: left; font-weight: 600; }
  .pr .sectors thead td { font: 700 11px/1 var(--f-body); letter-spacing: .1em; text-transform: uppercase; color: var(--ink-3); padding-bottom: 6px; }
  .pr .sectors th { color: var(--ink-3); width: 1.5em; }
  .pr .sectors .num { text-align: right; }
  .pr .sectors tbody tr:nth-child(odd) { background: rgba(255,255,255,0.035); }
  .pr .sectors tr.best td:nth-child(3) { color: #fff; }
  .pr .sectors tr.best td:nth-child(3) { background: #8a2be2; border-radius: 6px; }
  .pr .sectors .ahead { color: #8ff0c0; }
  .pr .sectors .behind { color: #ffb0a6; }
  .pr .ed-card { width: min(380px, 100%); padding: 18px; display: grid; gap: 14px; align-content: start; max-height: calc(100cqh - 32px - 150px); overflow-y: auto; }
  .pr .ed-card .card-head { margin: 0; }
  .pr .ed-card h2 { font-size: 30px; }
  .pr .ed-meta { display: grid; gap: 8px; }
  .pr .seg.sm button { padding: 7px 4px; font-size: 13px; }
  .pr .ed-themes button { display: grid; place-items: center; }
  .pr .ed-themes i { display: block; width: 26px; height: 16px; border-radius: 4px; background: linear-gradient(180deg, var(--a) 0 50%, var(--b) 50% 100%); }
  .pr .ed-palette { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .pr .ed-group { grid-column: 1 / -1; font: 700 11px/1 var(--f-body); letter-spacing: .12em; text-transform: uppercase; color: var(--ink-3); margin-top: 6px; }
  .pr .piece { display: flex; justify-content: space-between; align-items: center; gap: 4px; border: 0; border-radius: 10px; padding: 9px 8px; background: var(--paper-2); color: var(--ink); cursor: pointer; font-weight: 650; font-size: 13px; text-align: left; box-shadow: inset 0 0 0 1px var(--line); }
  .pr .piece:hover { box-shadow: inset 0 0 0 2px var(--accent); }
  .pr .piece:focus-visible { outline: 3px solid var(--signal); outline-offset: 1px; }
  .pr .piece kbd { font-size: 10px; min-width: 1.4em; padding: 0 4px; border-bottom-width: 1px; color: var(--ink-3); }
  .pr .ed-params { display: grid; gap: 8px; padding: 12px; border-radius: 14px; background: var(--paper-2); border: 1px solid var(--line); }
  .pr .ed-ph { display: flex; justify-content: space-between; align-items: baseline; }
  .pr .ed-prow { display: grid; grid-template-columns: 70px minmax(0, 1fr); gap: 8px; align-items: center; font-size: 13px; font-weight: 650; }
  .pr .ed-prow .seg { background: var(--paper-3); }
  .pr .ed-prow .seg button[aria-pressed="true"] { background: var(--accent); color: #fff; box-shadow: none; }
  .pr .ed-pmove { gap: 6px; }
  .pr .ed-bar { position: absolute; left: max(16px, env(safe-area-inset-left, 0px)); right: max(16px, env(safe-area-inset-right, 0px)); bottom: max(16px, env(safe-area-inset-bottom, 0px)); padding: 12px 14px; display: grid; gap: 10px; pointer-events: auto; }
  .pr .ed-chips { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; }
  .pr .pchip { flex: none; border: 0; border-radius: 10px; padding: 7px 10px; background: var(--paper-2); color: var(--ink); font: 650 13px var(--f-body); cursor: pointer; box-shadow: inset 0 0 0 1px var(--line); white-space: nowrap; }
  .pr .pchip.sel { background: var(--accent); color: #fff; box-shadow: none; }
  .pr .pchip.bad { box-shadow: inset 0 0 0 2px var(--bad); }
  .pr .pchip.sel.bad { background: var(--bad); }
  .pr .pchip.s-ice { background-image: linear-gradient(0deg, #9fe0ff 0 4px, transparent 4px); }
  .pr .pchip.s-sand { background-image: linear-gradient(0deg, #e0b56a 0 4px, transparent 4px); }
  .pr .pchip.open { border-style: dashed; box-shadow: inset 0 0 0 1px var(--ink-3); }
  .pr .pchip.start, .pr .pchip.finish { font-style: italic; color: var(--ink-2); }
  .pr .pchip.start.sel { color: #fff; }
  .pr .pchip.finish { cursor: default; background: repeating-linear-gradient(45deg, rgba(255,255,255,.16) 0 6px, rgba(255,255,255,.05) 6px 12px); }
  .pr .pchip:focus-visible { outline: 3px solid var(--signal); outline-offset: 1px; }
  .pr .ed-foot { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .pr .ed-status { flex: 1 1 260px; display: flex; gap: 6px 14px; flex-wrap: wrap; font-size: 13px; font-weight: 650; color: var(--ink-2); }
  .pr .ed-status .ok { color: #8ff0c0; }
  .pr .ed-status .warn { color: #ffb0a6; }
  .pr .ed-actions { display: flex; gap: 6px; flex-wrap: wrap; }
  .pr .ed-actions .btn { width: auto; padding: 9px 12px; font-size: 14px; }
  .pr .ed-actions .btn.primary { padding: 9px 16px; }
  .pr .ed-actions .btn.primary .lbl { font-size: 20px; }
  .pr .ed-help { font-size: 12px; color: var(--ink-3); margin: 0; }
  .pr #scr-editor { align-items: flex-start; }
  @container pr (max-width: 760px) {
    .pr #scr-editor { flex-direction: column; }
    .pr .ed-card { width: 100%; max-height: 46cqh; }
    .pr .ed-palette { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .pr .ed-bar { position: static; margin-top: auto; }
  }
  .pr .rp-top { position: absolute; top: max(14px, env(safe-area-inset-top, 0px)); left: max(16px, env(safe-area-inset-left, 0px)); right: max(16px, env(safe-area-inset-right, 0px)); display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; pointer-events: none; color: #fff; text-shadow: 0 2px 10px var(--hud-shade); }
  .pr .rp-top .nm { font-size: clamp(20px, 3cqw, 28px); }
  .pr .rp-top .t { font-size: clamp(30px, 4.6cqw, 48px); font-variant-numeric: tabular-nums; text-align: right; }
  .pr .rp-top .sp { font: 700 14px var(--f-body); font-variant-numeric: tabular-nums; text-align: right; opacity: .9; }
  .pr .rp-rec { display: inline-flex; align-items: center; gap: 6px; font: 800 12px/1 var(--f-body); letter-spacing: .14em; text-transform: uppercase; margin-top: 6px; }
  .pr .rp-rec::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--bad); }
  .pr .rp-bar { position: absolute; left: 50%; transform: translateX(-50%); bottom: max(16px, env(safe-area-inset-bottom, 0px)); width: min(760px, calc(100% - 32px)); padding: 12px 14px; display: grid; gap: 10px; pointer-events: auto; }
  .pr .rp-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .pr .rp-row .seg { flex: 1 1 200px; }
  .pr .rp-row .btn { width: auto; padding: 9px 14px; font-size: 14px; }
  .pr .letterbox::before, .pr .letterbox::after { content: ''; position: absolute; left: 0; right: 0; height: 7cqh; background: #000; pointer-events: none; z-index: 0; }
  .pr .rp-top, .pr .rp-bar { z-index: 2; }
  .pr .letterbox::before { top: 0; }
  .pr .letterbox::after { bottom: 0; }
  .pr .code-card { width: min(520px, 100%); padding: 24px; display: grid; gap: 12px; margin: auto; }
  .pr .code-card h2 { margin: 0; font-size: 34px; }
  .pr .code-card textarea { width: 100%; box-sizing: border-box; min-height: 110px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--paper-2); font: 500 12px/1.4 ui-monospace, Menlo, Consolas, monospace; color: var(--ink); resize: vertical; word-break: break-all; }
  .pr .code-err { color: #ffb0a6; font-weight: 650; margin: 0; }
  .pr #touch { position: absolute; inset: 0; pointer-events: none; touch-action: none; user-select: none; -webkit-user-select: none; }
  .pr #touch > * { pointer-events: auto; }
  .pr .t-steer { position: absolute; left: 0; bottom: 0; width: 52%; height: 46%; }
  .pr .t-steer .rail { position: absolute; left: max(18px, env(safe-area-inset-left, 0px)); right: 30px; bottom: max(34px, env(safe-area-inset-bottom, 0px)); height: 8px; border-radius: 4px; background: rgba(255,255,255,0.22); }
  .pr .t-knob { position: absolute; bottom: max(14px, calc(env(safe-area-inset-bottom, 0px) - 6px)); left: 30%; width: 64px; height: 64px; margin-left: -32px; border-radius: 50%; background: rgba(255,255,255,0.28); box-shadow: inset 0 0 0 2px rgba(255,255,255,0.6); }
  .pr .t-steer.on .t-knob { background: rgba(255,255,255,0.45); }
  .pr .t-pedals { position: absolute; right: max(16px, env(safe-area-inset-right, 0px)); bottom: max(16px, env(safe-area-inset-bottom, 0px)); display: flex; gap: 12px; align-items: flex-end; }
  .pr .t-btn { border: 0; border-radius: 18px; color: #fff; font: 800 italic 18px var(--f-display); font-stretch: 80%; text-transform: uppercase; letter-spacing: .02em; background: rgba(6,12,28,0.45); box-shadow: inset 0 0 0 2px rgba(255,255,255,0.45); touch-action: none; }
  .pr .t-btn.on { background: rgba(61,107,255,0.75); }
  .pr #t-gas { width: 96px; height: 120px; }
  .pr #t-brake { width: 82px; height: 82px; }
  .pr .t-top { position: absolute; top: calc(max(14px, env(safe-area-inset-top, 0px)) + 56px); left: max(16px, env(safe-area-inset-left, 0px)); display: flex; gap: 8px; }
  .pr .t-top .t-btn { width: auto; padding: 9px 12px; font-size: 14px; border-radius: 10px; }
  .pr.touch-ui #minimap { bottom: auto; left: auto; top: calc(max(14px, env(safe-area-inset-top, 0px)) + 76px); right: max(16px, env(safe-area-inset-right, 0px)); width: 110px; height: 110px; }
  .pr.touch-ui .hud-speed { bottom: calc(max(14px, env(safe-area-inset-bottom, 0px)) + 132px); }
  .pr.touch-ui .hud-speed .v { font-size: 44px; }
  .pr.touch-ui .speedbar { width: 110px; }
  .pr.touch-ui .hud-hint { bottom: 50%; }
  @container pr (max-width: 520px) {
    .pr .menu-card { margin-left: 0; }
  }
  .pr.touch-ui #menu-keys, .pr.touch-ui .piece kbd, .pr.touch-ui .ed-help, .pr.touch-ui .custom-actions kbd { display: none; }
  .pr[data-screen="editor"] #toast { bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 130px); }
  .pr[data-screen="editor"] #stage, .pr[data-screen="editor"] #stage canvas { cursor: grab; touch-action: none; }
  @media (prefers-reduced-motion: reduce) {
    .pr * { transition: none !important; }
  }
`;

export const html = `<div id="stage" aria-hidden="true"></div>

<div id="boot">
  <div>
    <div class="logo display">Poly<b>rush</b></div>
    <p id="boot-msg">Lade 3D-Engine …</p>
  </div>
</div>

<section id="scr-menu" class="screen" hidden>
  <div class="card menu-card">
    <div class="logo display">Poly<b>rush</b></div>
    <p class="tag">13 Strecken, jeden Tag eine neue und eine Werkstatt für deine eigenen.</p>
    <button id="btn-player" class="player-chip" type="button">
      <span class="avatar" id="avatar">?</span>
      <span class="name" id="player-name">Fahrer</span>
      <span class="edit">Name ändern</span>
    </button>
    <div class="menu-nav">
      <button id="btn-play" class="btn primary" type="button"><span class="lbl">Fahren</span><small id="play-sub">01 · Aufwärmrunde</small></button>
      <button id="btn-daily" class="btn daily" type="button"><span><strong>Tagesstrecke</strong><span class="sub" id="daily-sub">Wird gebaut …</span></span><span aria-hidden="true">→</span></button>
      <button id="btn-tracks" class="btn" type="button"><span>Strecken &amp; Ranglisten</span><span aria-hidden="true">→</span></button>
      <div class="row2">
        <button id="btn-editor" class="btn" type="button"><span>Werkstatt<span class="sub" id="ed-sub"></span></span></button>
        <button id="btn-settings" class="btn" type="button"><span>Einstellungen<span class="sub" id="q-label">Mittel</span></span></button>
      </div>
      <button id="btn-lib" class="btn" type="button"><span>Zur Spielebibliothek</span><span aria-hidden="true">←</span></button>
    </div>
    <div class="medal-sum" id="medal-sum"></div>
    <p class="lb-status" id="lb-status"></p>
    <p class="keys" id="menu-keys"></p>
  </div>
</section>

<section id="scr-tracks" class="screen" hidden>
  <div class="tracks-wrap">
    <div class="card tracks-card">
      <div class="card-head">
        <button class="btn ghost" id="tracks-back" type="button">← Menü</button>
        <h2 class="display">Strecken</h2>
        <span class="muted" id="tracks-progress"></span>
      </div>
      <div class="tabs" id="tabs" role="tablist">
        <button type="button" role="tab" data-tab="campaign">Kampagne</button>
        <button type="button" role="tab" data-tab="custom">Eigene</button>
        <button type="button" role="tab" data-tab="community">Community</button>
      </div>
      <div class="custom-actions" id="custom-actions" hidden>
        <button class="btn" id="btn-new" type="button"><span>Neue Strecke bauen</span><kbd>N</kbd></button>
        <button class="btn" id="btn-import" type="button"><span>Code einfügen</span><span aria-hidden="true">↓</span></button>
      </div>
      <div class="track-grid" id="track-grid"></div>
    </div>
    <div class="card detail-card" id="detail"></div>
  </div>
</section>

<section id="scr-editor" class="screen" hidden>
  <div class="card ed-card">
    <div class="card-head">
      <button class="btn ghost" id="ed-back" type="button">← Strecken</button>
      <h2 class="display">Werkstatt</h2>
    </div>
    <div class="ed-meta">
      <input class="text-in" id="ed-name" maxlength="32" aria-label="Name der Strecke" autocomplete="off">
      <div class="seg sm ed-themes" id="ed-theme" role="group" aria-label="Landschaft">
        <button type="button" data-v="meadow" title="Wiese" aria-label="Wiese"><i style="--a:#3d8bff;--b:#6aa64a"></i></button>
        <button type="button" data-v="canyon" title="Canyon" aria-label="Canyon"><i style="--a:#4e8fe0;--b:#c87a45"></i></button>
        <button type="button" data-v="alpine" title="Gletscher" aria-label="Gletscher"><i style="--a:#2f74d6;--b:#e9f1f8"></i></button>
        <button type="button" data-v="sunset" title="Abendrot" aria-label="Abendrot"><i style="--a:#3b2a7a;--b:#ff9a62"></i></button>
        <button type="button" data-v="night" title="Neon" aria-label="Neon"><i style="--a:#05061a;--b:#7a5cff"></i></button>
      </div>
      <div class="seg sm" id="ed-width" role="group" aria-label="Fahrbahnbreite">
        <button type="button" data-v="10">10 m</button><button type="button" data-v="12">12 m</button><button type="button" data-v="14">14 m</button><button type="button" data-v="16">16 m</button>
      </div>
    </div>
    <div class="ed-palette" id="ed-palette"></div>
    <div class="ed-params" id="ed-params"></div>
    <p class="ed-help">Ziehen dreht die Ansicht, Mausrad zoomt. Neue Teile landen hinter dem markierten Teil. <kbd>,</kbd> <kbd>.</kbd> wechselt das Teil, <kbd>⌫</kbd> entfernt, <kbd>Ctrl</kbd>+<kbd>Z</kbd> macht rückgängig.</p>
  </div>
  <div class="card ed-bar">
    <div class="ed-chips" id="ed-chips"></div>
    <div class="ed-foot">
      <div class="ed-status" id="ed-status"></div>
      <div class="ed-actions">
        <button class="btn" id="ed-undo" type="button" title="Rückgängig (Ctrl+Z)">↶</button>
        <button class="btn" id="ed-redo" type="button" title="Wiederholen (Ctrl+Y)">↷</button>
        <button class="btn" id="ed-dice" type="button" title="Baut eine zufällige Strecke, die der Autopilot schafft">Zufall</button>
        <button class="btn" id="ed-share" type="button">Teilen</button>
        <button class="btn primary" id="ed-test" type="button"><span class="lbl">Testfahrt</span></button>
      </div>
    </div>
  </div>
</section>

<section id="scr-replay" class="screen letterbox" hidden>
  <div class="rp-top">
    <div><div class="nm display" id="rp-title">Replay</div><span class="rp-rec">Replay</span></div>
    <div><div class="t display" id="rp-time">0:00.000</div><div class="sp" id="rp-speedo"></div></div>
  </div>
  <div class="card rp-bar">
    <input type="range" id="rp-scrub" min="0" max="100" step="1" value="0" aria-label="Zeitpunkt">
    <div class="rp-row">
      <button class="btn primary" id="rp-play" type="button">Pause</button>
      <div class="seg sm" id="rp-cam" role="group" aria-label="Kamera">
        <button type="button" data-v="tv">TV</button><button type="button" data-v="chase">Verfolger</button><button type="button" data-v="heli">Helikopter</button>
      </div>
      <div class="seg sm" id="rp-speed" role="group" aria-label="Tempo">
        <button type="button" data-v="0.25">¼×</button><button type="button" data-v="0.5">½×</button><button type="button" data-v="1">1×</button><button type="button" data-v="2">2×</button>
      </div>
      <button class="btn ghost" id="rp-close" type="button">Schliessen</button>
    </div>
  </div>
</section>

<section id="scr-settings" class="screen dim" hidden>
  <div class="card settings-card">
    <div class="card-head" style="margin:0">
      <h2 class="display">Einstellungen</h2>
      <button class="btn ghost" id="settings-close" type="button">Fertig</button>
    </div>
    <form class="set" id="set-name-form">
      <label for="set-name">Fahrername</label>
      <div class="row">
        <input class="text-in" id="set-name" maxlength="18" autocomplete="nickname" style="flex:1 1 180px">
        <button class="btn inline" type="submit">Speichern</button>
      </div>
    </form>
    <div class="set">
      <span class="lbl">Grafik</span>
      <div class="seg" id="seg-quality" role="group" aria-label="Grafikstufe">
        <button type="button" data-v="low">Niedrig</button>
        <button type="button" data-v="medium">Mittel</button>
        <button type="button" data-v="ultra">Ultra</button>
      </div>
      <p class="hint" id="quality-desc"></p>
    </div>
    <div class="set">
      <label for="vol-music">Musik</label>
      <input type="range" id="vol-music" min="0" max="1" step="0.05">
    </div>
    <div class="set">
      <label for="vol-sfx">Effekte und Motor</label>
      <input type="range" id="vol-sfx" min="0" max="1" step="0.05">
    </div>
    <div class="set">
      <span class="lbl">Kamera</span>
      <div class="seg" id="seg-cam" role="group" aria-label="Kamera">
        <button type="button" data-v="0">Weit</button>
        <button type="button" data-v="1">Nah</button>
        <button type="button" data-v="2">Motorhaube</button>
      </div>
    </div>
    <div class="set">
      <span class="lbl">Controller</span>
      <p class="hint" id="pad-status"></p>
    </div>
    <div class="set">
      <span class="lbl">Touch-Steuerung</span>
      <div class="seg" id="seg-touch" role="group" aria-label="Touch-Steuerung">
        <button type="button" data-v="auto">Automatisch</button>
        <button type="button" data-v="on">An</button>
        <button type="button" data-v="off">Aus</button>
      </div>
    </div>
    <div class="set">
      <span class="lbl">Autofarbe</span>
      <div class="swatches" id="swatches"></div>
    </div>
    <div class="set">
      <label class="check"><input type="checkbox" id="chk-ghost-self"> Ghost meiner Bestzeit</label>
      <label class="check"><input type="checkbox" id="chk-ghost-rec"> Ghost des Streckenrekords</label>
      <label class="check"><input type="checkbox" id="chk-delta"> Laufender Abstand zur Bestzeit</label>
      <label class="check"><input type="checkbox" id="chk-skids"> Bremsspuren</label>
      <label class="check"><input type="checkbox" id="chk-fps"> Bilder pro Sekunde anzeigen</label>
    </div>
  </div>
</section>

<section id="hud" hidden>
  <div class="hud-tl">
    <button class="hud-btn" id="hud-pause" type="button" aria-label="Pause"><i></i><i></i></button>
    <div class="hud-tl-text">
      <span class="nm display" id="hud-track">–</span>
      <span class="hud-cp" id="hud-cp">Checkpoint 0 / 0</span>
    </div>
  </div>
  <div class="hud-time display" id="hud-time">0:00.000</div>
  <div class="hud-split" id="hud-split"></div>
  <div class="hud-delta" id="hud-delta"></div>
  <div class="hud-tr">
    <div class="hud-target" id="hud-target"></div>
    <div class="hud-target" id="hud-pb"></div>
    <div class="hud-fps" id="hud-fps" hidden></div>
  </div>
  <div class="hud-msg display" id="hud-msg"></div>
  <div class="hud-hint" id="hud-hint"></div>
  <canvas id="minimap" width="340" height="340"></canvas>
  <div class="hud-speed">
    <div class="v display" id="hud-speed">0</div>
    <div class="speedbar"><i id="hud-speedbar"></i></div>
    <div class="u">KM/H</div>
  </div>
</section>

<section id="touch" hidden>
  <div class="t-steer" id="t-steer"><div class="rail"></div><div class="t-knob" id="t-knob"></div></div>
  <div class="t-top"><button class="t-btn" id="t-cp" type="button">Checkpoint</button><button class="t-btn" id="t-restart" type="button">Neustart</button></div>
  <div class="t-pedals">
    <button class="t-btn" id="t-brake" type="button">Bremse</button>
    <button class="t-btn" id="t-gas" type="button">Gas</button>
  </div>
</section>

<section id="scr-pause" class="screen dim" hidden>
  <div class="card pause-card">
    <h2 class="display">Pause</h2>
    <button class="btn primary" id="p-resume" type="button"><span class="lbl">Weiter</span><small>Esc</small></button>
    <button class="btn" id="p-checkpoint" type="button"><span>Zum letzten Checkpoint</span><kbd>Enter</kbd></button>
    <button class="btn" id="p-restart" type="button"><span>Neustart</span><kbd>R</kbd></button>
    <button class="btn" id="p-name" type="button"><span>Name ändern</span><span class="muted" id="p-name-cur"></span></button>
    <button class="btn" id="p-settings" type="button"><span>Einstellungen</span></button>
    <button class="btn" id="p-exit" type="button"><span id="p-exit-lbl">Zur Streckenauswahl</span></button>
  </div>
</section>

<section id="scr-finish" class="screen dim" hidden>
  <div class="card finish-card" id="finish-card"></div>
</section>

<section id="scr-name" class="screen dim" hidden>
  <form class="card name-card" id="name-form">
    <span class="eyebrow">Fahrername</span>
    <h2 class="display">Wie heisst du?</h2>
    <p class="hint">Unter diesem Namen erscheinen deine Bestzeiten in der Rangliste. Du kannst ihn später ändern.</p>
    <input class="text-in" id="name-input" maxlength="18" autocomplete="nickname" placeholder="z. B. Turbo-Tom" required>
    <button class="btn primary" type="submit"><span class="lbl">Speichern</span><small>Enter</small></button>
    <button class="btn ghost" id="name-cancel" type="button">Abbrechen</button>
  </form>
</section>

<section id="scr-code" class="screen dim" hidden>
  <form class="card code-card" id="code-form">
    <span class="eyebrow">Streckencode</span>
    <h2 class="display" id="code-title">Code</h2>
    <p class="hint" id="code-text"></p>
    <textarea id="code-area" spellcheck="false" aria-label="Streckencode"></textarea>
    <p class="code-err" id="code-err" hidden>Das ist kein gültiger Streckencode.</p>
    <button class="btn primary" id="code-ok" type="submit"><span class="lbl">Kopieren</span></button>
    <div id="code-extra"></div>
    <button class="btn ghost" id="code-cancel" type="button">Schliessen</button>
  </form>
</section>

<div id="toast" role="status" aria-live="polite"></div>
`;
