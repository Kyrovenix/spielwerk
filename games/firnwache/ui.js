// Markup and styles of the shooter, scoped under .fw.
export const css = `
.fw { position: absolute; inset: 0; overflow: hidden; container: fw / size; isolation: isolate; background: #0b1017; color: #f2f5f8;
  --fw-ink: #f2f5f8; --fw-dim: #a9b4c2; --fw-glass: rgba(10, 15, 22, 0.78); --fw-line: rgba(255,255,255,0.12);
  --fw-accent: #ff6b2c; --fw-accent-2: #ff8a52; --fw-good: #3fd18b; --fw-bad: #ff4a3a;
  --fw-display: 'Barlow Condensed', 'Arial Narrow', 'Roboto Condensed', sans-serif; --fw-body: 'Archivo', 'Segoe UI', system-ui, sans-serif;
  font-family: var(--fw-body); font-size: 15px; line-height: 1.4; text-align: left; user-select: none; -webkit-user-select: none; }
.fw [hidden] { display: none !important; }
.fw canvas.fw-gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fw button { font: inherit; color: inherit; }
.fw kbd { display: inline-block; min-width: 1.5em; padding: 0 5px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.28); border-bottom-width: 2px; font: 700 12px/1.6 var(--fw-body); text-align: center; color: var(--fw-ink); background: rgba(255,255,255,0.06); }
.fw .fw-display { font-family: var(--fw-display); font-weight: 800; text-transform: uppercase; letter-spacing: 0.02em; line-height: 0.95; }

/* overlays */
.fw .fw-layer { position: absolute; inset: 0; display: flex; padding: max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(16px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px)); overflow-y: auto; }
.fw .fw-layer.dim { background: rgba(5, 8, 12, 0.55); }
.fw .fw-card { background: var(--fw-glass); border: 1px solid var(--fw-line); border-radius: var(--swg-r-xl, 22px); padding: 22px; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 24px 60px rgba(0,0,0,0.35); }
.fw .fw-btn { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; border: 1px solid var(--fw-line); border-radius: var(--swg-r-m, 14px); padding: 12px 15px; background: rgba(255,255,255,0.06); cursor: pointer; font-weight: 650; font-size: 15px; text-align: left; transition: background-color .12s, transform .12s; }
.fw .fw-btn:hover { background: rgba(255,255,255,0.12); }
.fw .fw-btn:focus-visible, .fw input:focus-visible, .fw .fw-seg button:focus-visible { outline: 3px solid var(--fw-accent); outline-offset: 2px; }
.fw .fw-btn.primary { background: var(--fw-accent); border-color: transparent; color: #1a0d05; }
.fw .fw-btn.primary:hover { background: var(--fw-accent-2); }
.fw .fw-btn.primary .lbl { font: 800 24px/1 var(--fw-display); text-transform: uppercase; letter-spacing: 0.03em; }
.fw .fw-btn small { opacity: 0.8; font-weight: 600; font-size: 13px; }
.fw .fw-btn.ghost { background: transparent; border-color: transparent; width: auto; padding: 8px 10px; }
.fw .fw-row { display: flex; gap: 8px; flex-wrap: wrap; }
.fw .fw-row > .fw-btn { flex: 1 1 140px; }
.fw .fw-eyebrow { font: 700 11px/1 var(--fw-body); letter-spacing: 0.16em; text-transform: uppercase; color: var(--fw-dim); }
.fw .fw-hint { color: var(--fw-dim); font-size: 13px; margin: 0; line-height: 1.5; }

/* title */
.fw #fw-title { align-items: flex-end; }
.fw .fw-title-card { width: min(470px, 100%); display: grid; gap: 16px; margin-top: auto; }
.fw .fw-logo { font: 800 clamp(52px, 11cqw, 84px)/0.86 var(--fw-display); text-transform: uppercase; letter-spacing: 0.01em; }
.fw .fw-logo span { color: var(--fw-accent); }
.fw .fw-sub { margin: 0; color: #d7dee7; max-width: 42ch; }
.fw .fw-best { display: flex; gap: 18px; flex-wrap: wrap; font-variant-numeric: tabular-nums; }
.fw .fw-best div { display: grid; gap: 2px; }
.fw .fw-best strong { font: 800 26px/1 var(--fw-display); }
.fw .fw-keys { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 13px; color: var(--fw-dim); margin: 0; align-items: center; }

/* hud */
.fw #fw-hud { position: absolute; inset: 0; pointer-events: none; text-shadow: 0 1px 8px rgba(0,0,0,0.55); }
.fw canvas.fw-cross { position: absolute; inset: 0; width: 100%; height: 100%; }
.fw .fw-vignette { position: absolute; inset: 0; opacity: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(170, 10, 0, 0.55) 100%); transition: opacity .15s; }
.fw .fw-top { position: absolute; left: 50%; top: max(12px, env(safe-area-inset-top, 0px)); transform: translateX(-50%); text-align: center; display: grid; gap: 2px; justify-items: center; }
.fw .fw-wave { font: 800 30px/1 var(--fw-display); text-transform: uppercase; letter-spacing: 0.04em; }
.fw .fw-left { font: 600 14px var(--fw-body); color: #dfe6ee; }
.fw .fw-score { position: absolute; right: max(18px, env(safe-area-inset-right, 0px)); top: max(12px, env(safe-area-inset-top, 0px)); text-align: right; display: grid; gap: 4px; justify-items: end; font-variant-numeric: tabular-nums; }
.fw .fw-score strong { font: 800 34px/1 var(--fw-display); }
.fw .fw-mult { font: 800 15px/1 var(--fw-display); padding: 3px 8px; border-radius: 5px; background: var(--fw-accent); color: #1a0d05; text-shadow: none; opacity: 0; transition: opacity .2s; }
.fw .fw-mult.on { opacity: 1; }
.fw .fw-fps { font: 600 12px var(--fw-body); color: var(--fw-dim); }
.fw .fw-health { position: absolute; left: max(18px, env(safe-area-inset-left, 0px)); bottom: max(16px, env(safe-area-inset-bottom, 0px)); display: grid; gap: 6px; width: min(240px, 36cqw); }
.fw .fw-hp { display: flex; align-items: baseline; gap: 6px; font-variant-numeric: tabular-nums; }
.fw .fw-hp strong { font: 800 44px/0.9 var(--fw-display); }
.fw .fw-hp span { font: 700 13px var(--fw-body); color: var(--fw-dim); letter-spacing: .1em; }
.fw .fw-bar { height: 7px; background: rgba(255,255,255,0.18); border-radius: 2px; overflow: hidden; transform: skewX(-18deg); }
.fw .fw-bar i { display: block; height: 100%; width: 100%; background: #f2f5f8; transition: width .15s, background-color .2s; }
.fw .fw-bar i.low { background: var(--fw-bad); }
.fw .fw-ammo { position: absolute; right: max(18px, env(safe-area-inset-right, 0px)); bottom: max(16px, env(safe-area-inset-bottom, 0px)); display: grid; gap: 6px; justify-items: end; font-variant-numeric: tabular-nums; }
.fw .fw-mag { display: flex; align-items: baseline; gap: 6px; }
.fw .fw-mag strong { font: 800 52px/0.9 var(--fw-display); }
.fw .fw-mag strong.empty { color: var(--fw-bad); }
.fw .fw-mag span { font: 700 22px/1 var(--fw-display); color: #c9d2dd; }
.fw .fw-wname { font: 700 13px var(--fw-body); letter-spacing: .08em; text-transform: uppercase; color: #dfe6ee; }
.fw .fw-slots { display: flex; gap: 5px; align-items: center; }
.fw .fw-slots b { width: 22px; height: 22px; display: grid; place-items: center; border-radius: 4px; font: 800 14px var(--fw-display); background: rgba(255,255,255,0.12); color: #dfe6ee; text-shadow: none; }
.fw .fw-slots b.on { background: #f2f5f8; color: #0b1017; }
.fw .fw-slots i { width: 9px; height: 12px; border-radius: 3px 3px 4px 4px; background: #9fb57f; margin-left: 2px; }
.fw .fw-slots i.off { background: rgba(255,255,255,0.18); }
.fw .fw-banner { position: absolute; left: 50%; top: 24%; transform: translateX(-50%); text-align: center; opacity: 0; transition: opacity .25s; display: grid; gap: 6px; justify-items: center; }
.fw .fw-banner.show { opacity: 1; }
.fw .fw-banner strong { font: 800 clamp(40px, 8cqw, 72px)/0.9 var(--fw-display); text-transform: uppercase; letter-spacing: 0.03em; }
.fw .fw-banner span { font: 600 16px var(--fw-body); color: #e6ecf2; }
.fw .fw-feed { position: absolute; left: calc(50% + 70px); top: calc(50% - 10px); display: grid; gap: 3px; font: 800 18px/1.1 var(--fw-display); text-transform: uppercase; letter-spacing: .02em; }
.fw .fw-feed div { animation: fw-pop 1.4s ease-out forwards; }
.fw .fw-feed em { font-style: normal; color: var(--fw-accent); }
@keyframes fw-pop { 0% { opacity: 0; transform: translateY(6px); } 12% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-10px); } }
.fw .fw-inter { font: 600 15px var(--fw-body); color: #e6ecf2; }
.fw .fw-inter kbd { text-shadow: none; }

/* pause, settings, game over */
.fw .fw-pause-card { margin: auto; width: min(400px, 100%); display: grid; gap: 10px; }
.fw .fw-pause-card h2, .fw .fw-set-card h2, .fw .fw-over-card h2 { margin: 0 0 6px; font: 800 44px/0.9 var(--fw-display); text-transform: uppercase; }
.fw .fw-set-card { margin: auto; width: min(520px, 100%); display: grid; gap: 16px; }
.fw .fw-set { display: grid; gap: 7px; }
.fw .fw-set label, .fw .fw-set .lbl { font-weight: 700; display: flex; justify-content: space-between; gap: 10px; }
.fw .fw-set output { font-variant-numeric: tabular-nums; color: var(--fw-dim); font-weight: 600; }
.fw input[type="range"] { width: 100%; accent-color: var(--fw-accent); }
.fw .fw-check { display: flex; gap: 10px; align-items: center; font-weight: 600; cursor: pointer; }
.fw .fw-check input { width: 18px; height: 18px; accent-color: var(--fw-accent); }
.fw .fw-set label.fw-check { justify-content: flex-start; }
.fw .fw-seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; background: rgba(255,255,255,0.06); border-radius: 9px; }
.fw .fw-seg button { border: 0; border-radius: 6px; padding: 8px 6px; background: transparent; cursor: pointer; font-weight: 650; color: var(--fw-dim); }
.fw .fw-seg button[aria-pressed="true"] { background: #f2f5f8; color: #0b1017; }
.fw .fw-over-card { margin: auto; width: min(560px, 100%); display: grid; gap: 16px; }
.fw .fw-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 10px; }
.fw .fw-stats div { display: grid; gap: 2px; padding: 10px 12px; border-radius: 9px; background: rgba(255,255,255,0.06); font-variant-numeric: tabular-nums; }
.fw .fw-stats strong { font: 800 28px/1 var(--fw-display); }
.fw .fw-stats span { font-size: 12px; color: var(--fw-dim); font-weight: 600; letter-spacing: .04em; }
.fw .fw-newbest { justify-self: start; padding: 4px 10px; border-radius: 99px; background: var(--fw-accent); color: #1a0d05; font-weight: 800; font-size: 13px; }
.fw .fw-lb { display: grid; gap: 2px; font-variant-numeric: tabular-nums; }
.fw .fw-lb div { display: grid; grid-template-columns: 2em minmax(0, 1fr) auto auto; gap: 10px; padding: 6px 8px; border-radius: 7px; font-size: 14px; }
.fw .fw-lb div:nth-child(odd) { background: rgba(255,255,255,0.04); }
.fw .fw-lb div.me { background: rgba(255,107,44,0.22); font-weight: 750; }
.fw .fw-lb .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fw .fw-lb .w { color: var(--fw-dim); }
.fw .fw-name { display: flex; gap: 8px; flex-wrap: wrap; }
.fw .fw-name input { flex: 1 1 180px; padding: 10px 12px; border-radius: 9px; border: 1px solid var(--fw-line); background: rgba(255,255,255,0.08); color: var(--fw-ink); font: 600 15px var(--fw-body); }
.fw .fw-note { position: absolute; left: 50%; bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 120px); transform: translateX(-50%); width: min(560px, calc(100% - 32px)); padding: 10px 14px; border-radius: 10px; background: rgba(10,15,22,0.85); border: 1px solid var(--fw-line); font-size: 13px; color: #dfe6ee; pointer-events: none; text-align: center; }

/* radar, boss, upgrades, the pick card */
.fw .fw-radar { position: absolute; left: max(18px, env(safe-area-inset-left, 0px)); top: max(12px, env(safe-area-inset-top, 0px)); width: 148px; height: 148px; }
.fw .fw-radar canvas { width: 100%; height: 100%; display: block; }
.fw .fw-boss { position: absolute; left: 50%; top: calc(max(12px, env(safe-area-inset-top, 0px)) + 62px); transform: translateX(-50%); width: min(460px, 56cqw); display: grid; gap: 5px; }
.fw .fw-boss .nm { display: flex; justify-content: space-between; align-items: baseline; font: 800 18px/1 var(--fw-display); text-transform: uppercase; letter-spacing: .06em; }
.fw .fw-boss .nm small { font: 700 12px var(--fw-body); letter-spacing: .04em; text-transform: none; color: #ffd0b8; }
.fw .fw-boss .bar { height: 10px; background: rgba(0,0,0,0.45); border: 1px solid rgba(255,255,255,0.25); border-radius: 2px; overflow: hidden; }
.fw .fw-boss .bar i { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, #ff4a2a, #ff8a3a); transition: width .12s; }
.fw .fw-boss .bar.t { height: 4px; width: 34%; }
.fw .fw-boss .bar.t i { background: #ffd23a; }
.fw .fw-perks { position: absolute; left: max(18px, env(safe-area-inset-left, 0px)); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 66px); display: flex; flex-wrap: wrap; gap: 4px; width: min(260px, 40cqw); }
.fw .fw-perks span, .fw .fw-plist i { position: relative; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 6px; background: rgba(10,15,22,0.6); border: 1px solid color-mix(in srgb, var(--c) 70%, transparent); color: var(--c); text-shadow: none; }
.fw .fw-perks b { position: absolute; right: -4px; bottom: -4px; font: 800 10px/14px var(--fw-body); min-width: 14px; height: 14px; border-radius: 7px; background: var(--c); color: #0b1017; text-align: center; }
.fw .fw-picks { position: absolute; left: 50%; bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 92px); transform: translateX(-50%); width: min(880px, calc(100% - 32px)); display: grid; gap: 8px; justify-items: center; text-shadow: none; }
.fw .fw-picks .row { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; width: 100%; }
.fw .fw-pc { position: relative; display: grid; grid-template-columns: 36px minmax(0, 1fr); gap: 2px 10px; align-content: start; padding: 11px 12px 12px; border-radius: 12px; background: rgba(10,15,22,0.78); border: 1px solid color-mix(in srgb, var(--c) 35%, transparent); transition: transform .15s, background-color .15s, border-color .15s; }
.fw .fw-pc .ic { grid-row: span 2; width: 36px; height: 36px; border-radius: 9px; display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 16%, transparent); }
.fw .fw-pc strong { font: 800 19px/1 var(--fw-display); text-transform: uppercase; letter-spacing: .02em; align-self: end; }
.fw .fw-pc small { font: 700 10.5px var(--fw-body); letter-spacing: .1em; text-transform: uppercase; color: var(--c); }
.fw .fw-pc p { grid-column: 1 / -1; margin: 6px 0 0; font-size: 13px; color: #dfe6ee; line-height: 1.38; }
.fw .fw-pc.on { background: color-mix(in srgb, var(--c) 22%, rgba(10,15,22,0.9)); border: 2px solid var(--c); transform: translateY(-6px); box-shadow: 0 10px 30px rgba(0,0,0,0.35); }
.fw .fw-pc .take { grid-column: 1 / -1; justify-self: start; margin-top: 8px; padding: 4px 10px; border-radius: 7px; background: var(--c); color: #0b1017; font: 800 13px var(--fw-body); }
.fw .fw-pc .take.hint { background: rgba(255,255,255,0.12); color: #dfe6ee; font-weight: 650; }
.fw .fw-pc .take kbd { color: #0b1017; border-color: rgba(0,0,0,0.35); background: rgba(255,255,255,0.35); }
.fw .fw-picks .how { font-size: 13px; color: #e6ecf2; padding: 5px 12px; border-radius: 8px; background: rgba(10,15,22,0.7); text-shadow: none; text-align: center; }
.fw .fw-lamp { position: absolute; right: max(18px, env(safe-area-inset-right, 0px)); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 104px); font: 700 11px var(--fw-body); letter-spacing: .12em; text-transform: uppercase; color: var(--fw-dim); }
.fw .fw-plist { display: grid; gap: 8px; max-height: 40cqh; overflow-y: auto; }
.fw .fw-plist div { display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 2px 10px; align-items: center; font-size: 13px; color: #dfe6ee; }
.fw .fw-plist i { grid-row: span 2; }
.fw .fw-plist strong { font-size: 14px; color: var(--fw-ink); }
.fw .fw-plist span { color: var(--fw-dim); }
.fw .fw-daily { display: grid; gap: 4px; }
.fw .fw-daily .fw-btn { align-items: flex-start; }
.fw .fw-daily .fw-btn .t { display: grid; gap: 3px; }
.fw .fw-daily .fw-btn .t b { font: 800 19px/1 var(--fw-display); text-transform: uppercase; letter-spacing: .03em; }
.fw .fw-daily .fw-btn .t span { font-size: 12.5px; color: #c9d2dd; font-weight: 500; line-height: 1.35; }
.fw .fw-tabs { display: flex; gap: 4px; }
.fw .fw-tabs button { border: 1px solid var(--fw-line); background: transparent; color: var(--fw-dim); border-radius: 7px; padding: 4px 10px; font: 650 13px var(--fw-body); cursor: pointer; }
.fw .fw-tabs button[aria-pressed="true"] { background: #f2f5f8; color: #0b1017; }
.fw .fw-wavelog { display: flex; gap: 3px; align-items: flex-end; height: 44px; }
.fw .fw-wavelog i { flex: 1 1 0; min-width: 4px; max-width: 22px; background: rgba(255,255,255,0.22); border-radius: 2px 2px 0 0; }
.fw .fw-wavelog i.b { background: var(--fw-accent); }
.fw .fw-update { justify-self: start; padding: 3px 9px; border-radius: 99px; background: rgba(255,107,44,0.18); color: #ffb48f; font: 700 12px var(--fw-body); letter-spacing: .04em; }

/* touch */
.fw #fw-touch { position: absolute; inset: 0; touch-action: none; }
.fw .fw-stick { position: absolute; left: 0; bottom: 0; width: 45%; height: 60%; }
.fw .fw-stick .base { position: absolute; width: 120px; height: 120px; margin: -60px 0 0 -60px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.35); background: rgba(255,255,255,0.06); display: none; }
.fw .fw-stick .knob { position: absolute; width: 54px; height: 54px; margin: -27px 0 0 -27px; border-radius: 50%; background: rgba(255,255,255,0.4); display: none; }
.fw .fw-stick.on .base, .fw .fw-stick.on .knob { display: block; }
.fw .fw-look { position: absolute; right: 0; top: 0; width: 55%; height: 100%; }
.fw .fw-tbtn { position: absolute; border-radius: 50%; border: 2px solid rgba(255,255,255,0.45); background: rgba(10,15,22,0.45); color: #fff; font: 800 13px var(--fw-display); text-transform: uppercase; letter-spacing: .04em; display: grid; place-items: center; touch-action: none; }
.fw .fw-tbtn.on { background: rgba(255,107,44,0.7); }
.fw #fwt-fire { width: 86px; height: 86px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 20px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 110px); font-size: 16px; }
.fw #fwt-fire { align-content: center; gap: 1px; }
.fw #fwt-fire small { display: none; font: 700 10px var(--fw-body); letter-spacing: .08em; opacity: .85; }
.fw #fwt-fire.auto small { display: block; }
.fw #fwt-ads { width: 58px; height: 58px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 120px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 150px); }
.fw #fwt-jump { width: 58px; height: 58px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 120px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 80px); }
.fw #fwt-reload { width: 50px; height: 50px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 36px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 210px); }
.fw #fwt-swap { width: 50px; height: 50px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 100px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 222px); }
.fw #fwt-nade { width: 50px; height: 50px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 170px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 222px); }
.fw #fwt-crouch { width: 50px; height: 50px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 190px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 92px); }
.fw #fwt-melee { width: 50px; height: 50px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 196px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 156px); }
.fw #fwt-pause { position: absolute; left: max(16px, env(safe-area-inset-left, 0px)); top: max(12px, env(safe-area-inset-top, 0px)); width: 44px; height: 44px; border-radius: 10px; border: 1px solid var(--fw-line); background: rgba(10,15,22,0.5); display: grid; place-items: center; }
.fw #fwt-pause i { display: inline-block; width: 5px; height: 16px; background: #fff; margin: 0 2px; border-radius: 1px; }
.fw.touch .fw-health { bottom: auto; top: calc(max(12px, env(safe-area-inset-top, 0px)) + 118px); }
.fw.touch .fw-radar { left: calc(max(16px, env(safe-area-inset-left, 0px)) + 54px); width: 100px; height: 100px; }
.fw.touch .fw-perks { bottom: auto; top: calc(max(12px, env(safe-area-inset-top, 0px)) + 186px); }
.fw.touch .fw-picks { bottom: auto; top: calc(max(12px, env(safe-area-inset-top, 0px)) + 104px); left: auto; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 264px); transform: none; width: clamp(230px, calc(100% - 560px), 620px); }
.fw.touch .fw-picks .how { display: none; }
.fw.touch .fw-pc strong { font-size: 17px; }
.fw.touch .fw-pc p { font-size: 12px; }
.fw.touch .fw-health { width: min(170px, 26cqw); }
.fw .fw-tpill { position: absolute; left: 50%; transform: translateX(-50%); height: 50px; padding: 0 26px; border-radius: 999px; border: 2px solid rgba(255,255,255,0.5); background: rgba(255,107,44,0.85); color: #1a0d05; font: 800 18px var(--fw-display); text-transform: uppercase; letter-spacing: .04em; touch-action: none; }
.fw #fwt-take { left: calc(max(16px, env(safe-area-inset-left, 0px)) + 10px); transform: none; bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 64px); height: 58px; padding: 0 30px; font-size: 20px; }
.fw #fwt-next { top: calc(max(12px, env(safe-area-inset-top, 0px)) + 50px); height: 40px; font-size: 15px; background: rgba(10,15,22,0.7); color: #fff; }
.fw.touch .fw-lamp { display: none; }
.fw.touch .fw-ammo { bottom: auto; top: calc(max(12px, env(safe-area-inset-top, 0px)) + 64px); }
.fw.touch .fw-health .fw-hp strong { font-size: 30px; }
.fw.touch .fw-ammo .fw-mag strong { font-size: 34px; }
.fw.touch .fw-keys { display: none; }
@container fw (max-width: 620px) {
  .fw .fw-wave { font-size: 22px; }
  .fw .fw-score strong { font-size: 24px; }
  .fw .fw-hp strong { font-size: 32px; }
  .fw .fw-mag strong { font-size: 36px; }
  .fw .fw-feed { left: 50%; transform: translateX(-50%); top: calc(50% + 46px); justify-items: center; }
  .fw .fw-radar { width: 104px; height: 104px; }
  .fw .fw-boss { top: calc(max(12px, env(safe-area-inset-top, 0px)) + 48px); }
}
/* narrow: only the selected offer, or the nearest one */
@container fw (max-width: 900px) {
  .fw.touch .fw-pc:not(.on):not(.near) { display: none; }
  .fw.touch .fw-picks .row:has(.on) .fw-pc.near:not(.on) { display: none; }
}
@container fw (max-width: 700px) {
  .fw .fw-pc:not(.on):not(.near) { display: none; }
  .fw .fw-picks .row:has(.on) .fw-pc.near:not(.on) { display: none; }
}
@container fw (max-height: 780px) {
  .fw .fw-keys { display: none; }
  .fw .fw-title-card { gap: 12px; }
}
@container fw (max-height: 640px) {
  .fw .fw-sub { display: none; }
  .fw .fw-daily .fw-btn .t span { display: none; }
}
@media (prefers-reduced-motion: reduce) { .fw * { transition: none !important; animation-duration: 0.01s !important; } }
`;

export const html = `
<canvas class="fw-gl" id="fw-gl"></canvas>

<section id="fw-hud" hidden>
  <canvas class="fw-cross" id="fw-cross"></canvas>
  <div class="fw-vignette" id="fw-vig"></div>
  <div class="fw-top"><div class="fw-wave" id="fw-wave">Welle 1</div><div class="fw-left" id="fw-left"></div></div>
  <div class="fw-score"><strong id="fw-score">0</strong><span class="fw-mult" id="fw-mult">×2</span><span class="fw-fps" id="fw-fps" hidden></span></div>
  <div class="fw-banner" id="fw-banner"><strong id="fw-banner-t"></strong><span id="fw-banner-s"></span></div>
  <div class="fw-feed" id="fw-feed"></div>
  <div class="fw-health"><div class="fw-hp"><strong id="fw-hp">100</strong><span>Zustand</span></div><div class="fw-bar"><i id="fw-hpbar"></i></div></div>
  <div class="fw-ammo">
    <div class="fw-mag"><strong id="fw-mag">30</strong><span id="fw-res">/ 150</span></div>
    <div class="fw-wname" id="fw-wname">SG-12 Sturmgewehr</div>
    <div class="fw-slots" id="fw-slots"><b>1</b><b>2</b><b>3</b><i></i><i></i><i></i></div>
  </div>
  <div class="fw-note" id="fw-note" hidden></div>
  <div class="fw-radar" id="fw-radar-box"><canvas id="fw-radar"></canvas></div>
  <div class="fw-boss" id="fw-boss" hidden><div class="nm"><span id="fw-boss-n">Pistenraupe</span><small id="fw-boss-s"></small></div><div class="bar"><i id="fw-boss-hp"></i></div><div class="bar t" id="fw-boss-tb"><i id="fw-boss-t"></i></div></div>
  <div class="fw-perks" id="fw-perks"></div>
  <div class="fw-picks" id="fw-pick" hidden></div>
  <div class="fw-lamp" id="fw-lamp" hidden></div>
</section>

<section id="fw-touch" hidden>
  <div class="fw-stick" id="fwt-stick"><div class="base"></div><div class="knob"></div></div>
  <div class="fw-look" id="fwt-look"></div>
  <button type="button" class="fw-tbtn" id="fwt-fire"><span>Feuer</span><small>Auto</small></button>
  <button type="button" class="fw-tbtn" id="fwt-ads">Ziel</button>
  <button type="button" class="fw-tbtn" id="fwt-jump">Sprung</button>
  <button type="button" class="fw-tbtn" id="fwt-crouch">Duck</button>
  <button type="button" class="fw-tbtn" id="fwt-reload">R</button>
  <button type="button" class="fw-tbtn" id="fwt-swap">Waffe</button>
  <button type="button" class="fw-tbtn" id="fwt-nade">Granate</button>
  <button type="button" class="fw-tbtn" id="fwt-melee">Schlag</button>
  <button type="button" class="fw-tpill" id="fwt-take" hidden>Nehmen</button>
  <button type="button" class="fw-tpill" id="fwt-next" hidden>Nächste Welle</button>
  <button type="button" id="fwt-pause" aria-label="Pause"><span><i></i><i></i></span></button>
</section>

<section id="fw-title" class="fw-layer">
  <div class="fw-card fw-title-card">
    <span class="fw-eyebrow">Station Firn · 2970 m ü. M.</span>
    <div class="fw-logo">Firn<span>wache</span></div>
    <p class="fw-sub">Die Wachroboter der Station sind ausser Kontrolle. Halte die Stellung, solange es geht. Jede Welle bringt mehr und schwerere Maschinen, und die Sonne sinkt.</p>
    <span class="fw-update">Update «Nachtschicht»: Upgrades, Boss, Nacht und Sturm</span>
    <div class="fw-best" id="fw-best"></div>
    <button class="fw-btn primary" id="fw-start" type="button"><span class="lbl">Einsatz starten</span><small id="fw-start-sub">Klick fängt die Maus</small></button>
    <div class="fw-daily"><button class="fw-btn" id="fw-daily" type="button"><span class="t"><b id="fw-daily-t">Tageseinsatz</b><span id="fw-daily-s"></span></span><small id="fw-daily-b"></small></button></div>
    <div class="fw-row">
      <button class="fw-btn" id="fw-open-set" type="button"><span>Einstellungen</span><span aria-hidden="true">→</span></button>
      <button class="fw-btn" id="fw-lib" type="button"><span>Zur Spielebibliothek</span><span aria-hidden="true">←</span></button>
    </div>
    <p class="fw-keys" id="fw-keys"></p>
  </div>
</section>

<section id="fw-pause" class="fw-layer dim" hidden>
  <div class="fw-card fw-pause-card">
    <h2>Pause</h2>
    <span class="fw-eyebrow" id="fw-p-run"></span>
    <button class="fw-btn primary" id="fw-resume" type="button"><span class="lbl">Weiter</span><small>Klick</small></button>
    <button class="fw-btn" id="fw-p-set" type="button"><span>Einstellungen</span></button>
    <button class="fw-btn" id="fw-p-restart" type="button"><span>Neu beginnen</span></button>
    <button class="fw-btn" id="fw-p-title" type="button"><span>Einsatz abbrechen</span></button>
    <p class="fw-hint">Esc gibt die Maus frei. Der Einsatz wartet, bis du weitermachst.</p>
    <div class="fw-plist" id="fw-p-perks"></div>
  </div>
</section>

<section id="fw-settings" class="fw-layer dim" hidden>
  <div class="fw-card fw-set-card">
    <div class="fw-row" style="justify-content:space-between;align-items:center"><h2>Einstellungen</h2><button class="fw-btn ghost" id="fw-set-close" type="button">Fertig</button></div>
    <div class="fw-set"><label for="fw-sens">Empfindlichkeit <output id="fw-sens-o"></output></label><input type="range" id="fw-sens" min="0.2" max="3" step="0.05"></div>
    <div class="fw-set"><label for="fw-fov">Sichtfeld (horizontal) <output id="fw-fov-o"></output></label><input type="range" id="fw-fov" min="75" max="115" step="1"></div>
    <div class="fw-set"><label for="fw-vol">Lautstärke <output id="fw-vol-o"></output></label><input type="range" id="fw-vol" min="0" max="1" step="0.05"></div>
    <div class="fw-set"><span class="lbl">Grafik</span>
      <div class="fw-seg" id="fw-q" role="group" aria-label="Grafikstufe"><button type="button" data-v="low">Niedrig</button><button type="button" data-v="medium">Mittel</button><button type="button" data-v="high">Hoch</button></div>
      <p class="fw-hint" id="fw-q-desc"></p>
    </div>
    <div class="fw-set"><span class="lbl">Zielhilfe</span>
      <div class="fw-seg" id="fw-assist" role="group" aria-label="Zielhilfe"><button type="button" data-v="">Auto</button><button type="button" data-v="off">Aus</button><button type="button" data-v="normal">Normal</button><button type="button" data-v="strong">Stark</button></div>
      <p class="fw-hint" id="fw-assist-desc"></p>
    </div>
    <div class="fw-set"><span class="lbl">Auto-Feuer</span>
      <div class="fw-seg" id="fw-auto" role="group" aria-label="Auto-Feuer"><button type="button" data-v="">Auto</button><button type="button" data-v="1">An</button><button type="button" data-v="0">Aus</button></div>
      <p class="fw-hint" id="fw-auto-desc"></p>
    </div>
    <div class="fw-set"><span class="lbl">Taschenlampe</span>
      <div class="fw-seg" id="fw-light" role="group" aria-label="Taschenlampe"><button type="button" data-v="auto">Automatisch</button><button type="button" data-v="off">Nur mit T</button></div>
      <p class="fw-hint">Automatisch geht sie in der Dämmerung an. Umschalten mit T oder Steuerkreuz unten.</p>
    </div>
    <div class="fw-set">
      <label class="fw-check"><input type="checkbox" id="fw-radar-on"> Radar anzeigen</label>
      <label class="fw-check"><input type="checkbox" id="fw-inv"> Maus-Y umkehren</label>
      <label class="fw-check"><input type="checkbox" id="fw-showfps"> Bilder pro Sekunde anzeigen</label>
    </div>
  </div>
</section>

<section id="fw-over" class="fw-layer dim" hidden>
  <div class="fw-card fw-over-card" id="fw-over-card"></div>
</section>
`;
