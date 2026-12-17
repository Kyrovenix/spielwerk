// Markup and styles of Pinball Arcade: the canvas, touch surface, HUD panels, the overlay
// buttons and all menu screens. Styles are scoped under .pb.
export const css = `
.pb { position: absolute; inset: 0; overflow: hidden; background: radial-gradient(120% 90% at 50% 20%, #1a1233 0%, #08060f 60%, #030208 100%);
  color: #eef3fb; font: 15px/1.4  'Archivo', 'Segoe UI', system-ui, sans-serif; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
.pb *, .pb *::before, .pb *::after { box-sizing: border-box; }
.pb-cv { position: absolute; left: 0; top: 0; display: block; }
.pb-touch { position: absolute; inset: 0; touch-action: none; cursor: pointer; }
.pb-hud { position: absolute; inset: 0; pointer-events: none; }
.pb-disp { font-family: 'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif; font-weight: 900; text-transform: uppercase; letter-spacing: .02em; line-height: .95; }
.pb-num { font-variant-numeric: tabular-nums; }
.pb [hidden] { display: none !important; }

/* side panels (wide screens) */
.pb-side { position: absolute; top: 0; bottom: 0; display: flex; flex-direction: column; gap: 12px; padding: 14px; overflow: hidden; }
.pb-side.l { align-items: stretch; }
.pb-dmd { width: 100%; aspect-ratio: 4 / 1; border-radius: 8px; background: #0a0503; box-shadow: 0 0 0 2px #2a1d12, 0 0 0 4px #000, 0 10px 30px rgba(0,0,0,.6); display: block; }
.pb-card { background: rgba(18, 14, 34, .78); border: 1px solid rgba(255,255,255,.1); border-radius: 12px; padding: 12px 14px; display: grid; gap: 6px; backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.pb-lbl { font: 700 10px/1 'Archivo', sans-serif; letter-spacing: .14em; text-transform: uppercase; color: #8f9bb8; }
.pb-score { font-size: clamp(26px, 3.2vw, 44px); color: #fff; }
.pb-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.pb-chip { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 999px; background: rgba(255,255,255,.08); font-weight: 700; font-size: 13px; }
.pb-chip.on { background: var(--acc, #ff3df2); color: #12051a; }
.pb-balls { display: inline-flex; gap: 4px; }
.pb-balls i { width: 11px; height: 11px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff, #8d95a8 60%, #2a2f3a); }
.pb-balls i.off { opacity: .18; }
.pb-mis { display: grid; gap: 6px; }
.pb-mi { display: grid; grid-template-columns: 18px minmax(0,1fr) auto; gap: 8px; align-items: center; font-size: 13px; color: #c8d1e4; }
.pb-mi b { width: 18px; height: 18px; border-radius: 5px; display: grid; place-items: center; font-size: 11px; background: rgba(255,255,255,.08); }
.pb-mi.done b { background: var(--acc2, #21e6ff); color: #06121a; }
.pb-mi.cur { color: #fff; font-weight: 700; }
.pb-mi span:last-child { font-variant-numeric: tabular-nums; color: #8f9bb8; }
.pb-bar { height: 4px; border-radius: 2px; background: rgba(255,255,255,.08); overflow: hidden; }
.pb-bar i { display: block; height: 100%; background: var(--acc2, #21e6ff); }
.pb-keys { display: grid; grid-template-columns: max-content 1fr; gap: 4px 10px; font-size: 12px; color: #a9b4cc; }
.pb-keys kbd { font: 700 11px 'Archivo', sans-serif; padding: 1px 6px; border: 1px solid rgba(255,255,255,.2); border-bottom-width: 2px; border-radius: 5px; color: #fff; justify-self: start; }
.pb-compact .pb-score { font-size: 24px; }
.pb-compact .pb-keys, .pb-compact .pb-hide-c { display: none; }
.pb-compact.pb-side { padding: 8px; gap: 8px; }
.pb-compact .pb-card { padding: 9px 10px; }
.pb-compact .pb-mi { font-size: 12px; grid-template-columns: 16px minmax(0,1fr); }
.pb-compact .pb-mi span:last-child { display: none; }

/* top bar when there is spare height */
.pb-topbar { position: absolute; left: 0; right: 0; top: 0; display: flex; gap: 10px; align-items: center; justify-content: center; padding: 8px 10px; }
.pb-topbar .pb-dmd { width: min(312px, 62%); }

/* overlay HUD on phones */
.pb-ov { position: absolute; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; padding: 6px 8px; }
.pb-ov .s { font-size: 24px; color: #fff; text-shadow: 0 2px 6px #000, 0 0 12px rgba(0,0,0,.8); }
.pb-ov .m { font-size: 11px; color: #d6deee; text-shadow: 0 1px 4px #000; max-width: 52vw; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pb-ov .r { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; padding-right: 40px; }
.pb-msg { position: absolute; left: 50%; transform: translateX(-50%); padding: 4px 12px; border-radius: 999px; background: rgba(0,0,0,.6); font-weight: 800; font-size: 13px; white-space: nowrap; }

/* buttons over the table */
.pb-btn-ic { position: absolute; width: 40px; height: 40px; border-radius: 12px; border: 1px solid rgba(255,255,255,.18); background: rgba(10, 8, 22, .72); color: #fff; display: grid; place-items: center; pointer-events: auto; cursor: pointer; touch-action: manipulation; }
.pb-btn-ic svg { width: 18px; height: 18px; fill: currentColor; }
.pb-nudge { position: absolute; height: 34px; padding: 0 12px; border-radius: 999px; border: 1px solid rgba(255,255,255,.2); background: rgba(10, 8, 22, .6); color: #fff; font: 800 12px 'Archivo', sans-serif; letter-spacing: .08em; text-transform: uppercase; pointer-events: auto; touch-action: manipulation; }
.pb-launch { position: absolute; border-radius: 14px; border: 2px dashed rgba(255,255,255,.35); display: grid; place-items: start center; padding-top: 10px; pointer-events: none; animation: pbPulse 1.4s ease-in-out infinite; }
.pb-launch span { font: 800 11px/1.2 'Archivo', sans-serif; text-transform: uppercase; letter-spacing: .06em; background: rgba(0,0,0,.65); padding: 4px 7px; border-radius: 8px; text-align: center; }
@keyframes pbPulse { 50% { border-color: rgba(255,255,255,.8); } }
.pb-zones { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 1fr; pointer-events: none; transition: opacity .6s; }
.pb-zones div { display: grid; place-items: end center; padding-bottom: 18%; font: 800 13px 'Archivo', sans-serif; letter-spacing: .1em; color: rgba(255,255,255,.7); background: linear-gradient(0deg, rgba(255,255,255,.06), transparent 55%); }
.pb-zones div + div { border-left: 1px dashed rgba(255,255,255,.2); }
.pb-rotate { position: absolute; inset: auto 10px 10px 10px; padding: 10px 12px; border-radius: 12px; background: rgba(0,0,0,.7); font-size: 13px; text-align: center; pointer-events: none; }
.pb-fps { position: absolute; left: 6px; bottom: 6px; font: 11px monospace; color: #9f9; pointer-events: none; }

/* menus */
.pb-menu { position: absolute; inset: 0; display: grid; place-items: center; padding: 14px; background: rgba(4, 3, 10, .55); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); overflow: auto; }
.pb-menu.pb-clear { background: linear-gradient(90deg, rgba(4,3,10,.85), rgba(4,3,10,.35) 60%, rgba(4,3,10,.2)); }
.pb-panel { width: min(560px, 100%); max-height: 100%; overflow: auto; background: rgba(14, 11, 28, .94); border: 1px solid rgba(255,255,255,.12); border-radius: 16px; padding: 20px; display: grid; gap: 14px; box-shadow: 0 24px 60px rgba(0,0,0,.6); overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y; }
.pb-panel.wide { width: min(980px, 100%); }
.pb-panel h2 { margin: 0; font-size: clamp(30px, 6vw, 46px); }
.pb-panel h3 { margin: 0; font-size: 22px; }
.pb-panel p { margin: 0; color: #c3cde0; }
.pb-btns { display: grid; gap: 8px; }
.pb-btn { min-height: 46px; padding: 0 18px; border-radius: var(--swg-r-m, 14px); border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.06); color: #fff; font: 700 16px 'Archivo', sans-serif; cursor: pointer; text-align: left; display: flex; align-items: center; justify-content: space-between; gap: 10px; touch-action: manipulation; }
.pb-btn:hover, .pb-btn:focus-visible { background: rgba(255,255,255,.12); outline: none; border-color: rgba(255,255,255,.4); }
.pb-btn.pri { background: var(--acc, #ff3df2); color: #12051a; border-color: transparent; font: 900 24px 'Big Shoulders Display', 'Arial Narrow', sans-serif; text-transform: uppercase; justify-content: center; }
.pb-btn.sm { min-height: 38px; font-size: 14px; }
.pb-btn small { color: #9aa6bf; font-weight: 600; font-size: 12px; }
.pb-btn.pri small { color: inherit; opacity: .7; }
.pb-x { justify-self: end; }
.pb-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.pb-logo { font-size: clamp(44px, 9vw, 84px); line-height: .85; background: linear-gradient(180deg, #fff 10%, var(--acc2, #21e6ff) 55%, var(--acc, #ff3df2)); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 4px 18px rgba(255, 61, 242, .35)); }
.pb-title { display: grid; gap: 16px; width: min(420px, 100%); justify-self: start; align-self: center; }
.pb-title .pb-btns { gap: 7px; }
.pb-sub { color: #aab6cd; font-size: 14px; }
.pb-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.pb-tcard { display: grid; grid-template-rows: auto 1fr; border-radius: 14px; overflow: hidden; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); cursor: pointer; text-align: left; color: #fff; padding: 0; font: inherit; }
.pb-tcard:hover, .pb-tcard:focus-visible { border-color: var(--c); outline: none; box-shadow: 0 0 0 1px var(--c), 0 10px 30px rgba(0,0,0,.4); }
.pb-tcard canvas { width: 100%; aspect-ratio: 16 / 10; display: block; background: #000; }
.pb-tcard .in { padding: 10px 12px 12px; display: grid; gap: 4px; }
.pb-tcard .t { font-size: 24px; color: var(--c); }
.pb-tcard .d { font-size: 13px; color: #b9c3d8; }
.pb-tcard .b { font-size: 13px; color: #fff; font-weight: 700; display: flex; justify-content: space-between; margin-top: 4px; }
.pb-tcard.sel { border-color: var(--c); }
.pb-tcard .pb-btn.pri { background: var(--c); }
.pb-tabs { display: flex; gap: 4px; padding: 4px; background: rgba(255,255,255,.05); border-radius: 10px; overflow-x: auto; }
.pb-tabs button { border: 0; background: transparent; color: #a9b4cc; padding: 7px 11px; border-radius: 7px; font: 700 14px 'Archivo', sans-serif; cursor: pointer; white-space: nowrap; }
.pb-tabs button[aria-selected="true"] { background: rgba(255,255,255,.12); color: #fff; }
.pb-list { display: grid; gap: 2px; }
.pb-list div { display: grid; grid-template-columns: 2em minmax(0,1fr) auto; gap: 10px; padding: 7px 10px; border-radius: 8px; font-variant-numeric: tabular-nums; font-size: 14px; }
.pb-list div:nth-child(odd) { background: rgba(255,255,255,.04); }
.pb-list div.me { background: rgba(255, 210, 58, .14); font-weight: 700; }
.pb-list span:first-child { color: #7d89a6; font-weight: 800; }
.pb-ach { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
.pb-ach div { display: grid; grid-template-columns: 36px 1fr; gap: 10px; align-items: center; padding: 10px; border-radius: 10px; background: rgba(255,255,255,.04); }
.pb-ach div i { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-weight: 900; background: rgba(255,255,255,.08); color: #6f7a93; }
.pb-ach div.on i { background: linear-gradient(135deg, #ffe14d, #ff9a3d); color: #2a1500; }
.pb-ach b { display: block; font-size: 14px; }
.pb-ach small { color: #9aa6bf; font-size: 12px; }
.pb-ach div:not(.on) b { color: #8f9ab2; }
.pb-set { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 14px; align-items: center; }
.pb-set label { font-weight: 600; }
.pb-set input[type=range] { width: min(200px, 40vw); accent-color: var(--acc, #ff3df2); }
.pb-set select { height: 36px; border-radius: 8px; background: #1d1838; color: #fff; border: 1px solid rgba(255,255,255,.2); padding: 0 8px; font: 600 14px 'Archivo', sans-serif; }
.pb-tog { width: 52px; height: 30px; border-radius: 999px; border: 0; background: rgba(255,255,255,.15); position: relative; cursor: pointer; }
.pb-tog::after { content: ""; position: absolute; left: 3px; top: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; transition: transform .15s; }
.pb-tog[aria-pressed="true"] { background: var(--acc, #ff3df2); }
.pb-tog[aria-pressed="true"]::after { transform: translateX(22px); }
.pb-tog:disabled { opacity: .35; cursor: not-allowed; }
.pb-skins { display: flex; gap: 8px; flex-wrap: wrap; }
.pb-skins button { width: 40px; height: 40px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; }
.pb-skins button[aria-pressed="true"] { border-color: #fff; box-shadow: 0 0 0 2px var(--acc, #ff3df2); }
.pb-skins button:disabled { opacity: .25; cursor: not-allowed; }
.pb-help { display: grid; gap: 10px; font-size: 14px; color: #c8d1e4; }
.pb-help h4 { margin: 6px 0 0; font-size: 15px; color: #fff; }
.pb-help ul { margin: 0; padding-left: 18px; display: grid; gap: 4px; }
.pb-big { font-size: clamp(40px, 9vw, 70px); color: #fff; }
.pb-rec { display: inline-flex; padding: 4px 10px; border-radius: 8px; background: linear-gradient(90deg, #ffe14d, #ff9a3d); color: #2a1500; font-weight: 900; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; justify-self: start; }
.pb-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; }
.pb-stats div { padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,.05); display: grid; gap: 2px; }
.pb-stats b { font-size: 20px; font-variant-numeric: tabular-nums; }
.pb-stats span { font-size: 12px; color: #9aa6bf; }
.pb-note { font-size: 12px; color: #8f9bb8; }
.pb-name { display: flex; gap: 8px; }
.pb-name input { flex: 1; min-width: 0; height: 42px; border-radius: 10px; border: 1px solid rgba(255,255,255,.2); background: #1d1838; color: #fff; padding: 0 12px; font: 600 16px 'Archivo', sans-serif; user-select: text; -webkit-user-select: text; }
@media (max-width: 520px) {
  .pb-panel { padding: 16px; gap: 12px; }
  .pb-cards { grid-template-columns: 1fr 1fr; gap: 8px; }
  .pb-tcard .t { font-size: 19px; }
  .pb-tcard .d { display: none; }
  .pb-btn { min-height: 44px; font-size: 15px; }
}
:fullscreen .pb-safe, .pb-safe-on .pb-safe { padding-top: max(6px, env(safe-area-inset-top, 0px)); }
`;

const ICON = {
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8a5 5 0 0 1 0 8" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2"/></svg>',
};
export { ICON };

export const html = `
<canvas class="pb-cv" id="pb-cv"></canvas>
<div class="pb-touch" id="pb-touch" aria-label="Spielfeld: linke Hälfte linker Flipper, rechte Hälfte rechter Flipper"></div>
<div class="pb-hud" id="pb-hud">
  <div class="pb-zones" id="pb-zones" hidden><div>LINKS</div><div>RECHTS</div></div>
  <div class="pb-side l" id="pb-sl" hidden>
    <canvas class="pb-dmd" id="pb-dmd"></canvas>
    <div class="pb-card">
      <span class="pb-lbl">Punkte</span>
      <span class="pb-score pb-disp pb-num" id="pb-score">0</span>
      <div class="pb-row"><span class="pb-balls" id="pb-balls"></span><span class="pb-chip" id="pb-mult">1×</span><span class="pb-chip" id="pb-combo" hidden></span><span class="pb-chip" id="pb-mbchip" hidden>MULTIBALL</span><span class="pb-chip" id="pb-save" hidden>BALL SAVE</span></div>
    </div>
    <div class="pb-card pb-hide-c"><span class="pb-lbl">Rekord</span><span class="pb-num" id="pb-best">–</span></div>
  </div>
  <div class="pb-side r" id="pb-sr" hidden>
    <div class="pb-card"><span class="pb-lbl" id="pb-tname">Missionen</span><div class="pb-mis" id="pb-mis"></div></div>
    <div class="pb-card pb-keys-card pb-hide-c"><span class="pb-lbl">Steuerung</span><div class="pb-keys" id="pb-keys"></div></div>
  </div>
  <div class="pb-topbar" id="pb-tb" hidden><canvas class="pb-dmd" id="pb-dmd2"></canvas></div>
  <div class="pb-ov pb-safe" id="pb-ov" hidden>
    <div><div class="s pb-disp pb-num" id="pb-ovs">0</div><div class="m" id="pb-ovm"></div></div>
    <div class="r"><span class="pb-balls" id="pb-ovb"></span><span class="pb-chip" id="pb-ovx">1×</span></div>
  </div>
  <div class="pb-msg" id="pb-ovmsg" hidden></div>
  <div class="pb-launch" id="pb-launch" hidden><span>Halten<br>loslassen</span></div>
  <div class="pb-rotate" id="pb-rotate" hidden>Im Hochformat ist der Tisch grösser.</div>
  <div class="pb-fps" id="pb-fps" hidden></div>
</div>
<button class="pb-btn-ic" id="pb-pause" type="button" aria-label="Pause">${ICON.pause}</button>
<button class="pb-btn-ic" id="pb-mute" type="button" aria-label="Ton aus">${ICON.sound}</button>
<button class="pb-nudge" id="pb-nudge" type="button" hidden>Stoss</button>
<div class="pb-menu" id="pb-menu"></div>
`;
