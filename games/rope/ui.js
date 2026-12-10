// Rope Physics: markup and styles of the menus, the level HUD and the dialogs. Styles are
// scoped under .rp so nothing leaks into the site.
export const ICON = {
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  restart: '<svg viewBox="0 0 24 24"><path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4 4v6h6z"/></svg>',
  hint: '<svg viewBox="0 0 24 24"><path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.6.5 1 1.2 1 2V17h5.6v-.7c0-.8.4-1.5 1-2A6.5 6.5 0 0 0 12 2.5zM9.4 19h5.2v1.3c0 .9-.7 1.6-1.6 1.6h-2c-.9 0-1.6-.7-1.6-1.6z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.2l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.3l-6 3.3 1.3-6.7-5-4.7 6.8-.8z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h1.5v11h-13V10zm2.5 0h5V8a2.5 2.5 0 0 0-5 0z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  zoom: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15.5 15.5l5 5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>',
};

export const css = `
.rp { position: absolute; inset: 0; overflow: hidden; background: #0b1220; color: #f2f6fc; font: 15px/1.4 'Archivo', 'Segoe UI', system-ui, sans-serif;
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; --acc: #6cc04a; --acc2: #2f7d32; }
.rp *, .rp *::before, .rp *::after { box-sizing: border-box; }
.rp [hidden] { display: none !important; }
.rp-cv, .rp-trail { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }
.rp-trail { touch-action: none; cursor: crosshair; }
.rp-trail.rp-hover { cursor: pointer; }
.rp-trail.rp-grab { cursor: grab; }
.rp-disp { font-family: 'Big Shoulders Display', 'Barlow Condensed', 'Arial Narrow', sans-serif; font-weight: 900; text-transform: uppercase; letter-spacing: .02em; line-height: .92; }
.rp button { font: inherit; color: inherit; cursor: pointer; }
.rp svg { width: 22px; height: 22px; fill: currentColor; flex: none; }

/* HUD */
.rp-hud { position: absolute; inset: 0; pointer-events: none; }
.rp-top { position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center; gap: 8px; padding: max(8px, env(safe-area-inset-top, 0px)) max(10px, env(safe-area-inset-right, 0px)) 8px max(10px, env(safe-area-inset-left, 0px));
  background: linear-gradient(180deg, rgba(5,10,20,.55), rgba(5,10,20,0)); pointer-events: none; }
.rp-ib { pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 46px; height: 46px; padding: 0 12px; border-radius: 14px; border: 1px solid rgba(255,255,255,.18);
  background: rgba(12,20,36,.72); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); font-weight: 750; }
.rp-ib:hover { background: rgba(30,44,70,.85); }
.rp-ib:active { transform: scale(.96); }
.rp-ib.rp-pulse { animation: rp-pulse 1.1s ease-in-out infinite; border-color: var(--acc); }
@keyframes rp-pulse { 50% { box-shadow: 0 0 0 6px rgba(255,255,255,.18); } }
.rp-ib .rp-n { font-variant-numeric: tabular-nums; font-size: 13px; opacity: .8; }
.rp-lvl { display: grid; line-height: 1.05; padding: 0 6px; min-width: 0; text-shadow: 0 1px 6px rgba(0,0,0,.5); }
.rp-lvl span { font: 700 11px/1 'Archivo', sans-serif; letter-spacing: .14em; text-transform: uppercase; opacity: .8; }
.rp-lvl strong { font-family: 'Big Shoulders Display', 'Arial Narrow', sans-serif; font-weight: 900; font-size: 24px; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rp-sp { flex: 1; }
.rp-stars { display: flex; gap: 3px; padding: 0 4px; }
.rp-stars i { width: 28px; height: 28px; display: grid; place-items: center; color: rgba(255,255,255,.22); transition: transform .3s, color .3s; filter: drop-shadow(0 2px 4px rgba(0,0,0,.4)); }
.rp-stars i svg { width: 28px; height: 28px; }
.rp-stars i.on { color: #ffd23a; transform: scale(1.18); }
.rp-tip { position: absolute; left: 50%; bottom: max(14px, env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); max-width: min(560px, calc(100% - 24px)); padding: 10px 16px; border-radius: 14px;
  background: rgba(10,16,30,.82); border: 1px solid rgba(255,225,74,.5); font-weight: 650; text-align: center; pointer-events: none; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.rp-tip b { color: #ffe14a; }
.rp-msg { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); padding: 14px 22px; border-radius: 16px; background: rgba(10,16,30,.85); font: 900 30px/1 'Big Shoulders Display', 'Arial Narrow', sans-serif;
  text-transform: uppercase; letter-spacing: .03em; text-align: center; pointer-events: none; animation: rp-in .25s ease-out; }
.rp-msg small { display: block; font: 600 14px/1.3 'Archivo', sans-serif; text-transform: none; letter-spacing: 0; opacity: .8; margin-top: 6px; }
@keyframes rp-in { from { opacity: 0; transform: translate(-50%, -40%) scale(.9); } }

/* screens */
.rp-screen { position: absolute; inset: 0; display: flex; flex-direction: column; overflow: auto; -webkit-overflow-scrolling: touch;
  padding: max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(16px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
  background: linear-gradient(180deg, rgba(6,10,20,.55), rgba(6,10,20,.82)); }
.rp-modal { align-items: center; justify-content: center; background: rgba(5,9,18,.62); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.rp-card { width: min(440px, 100%); border-radius: 22px; padding: 22px; background: linear-gradient(180deg, rgba(26,38,62,.96), rgba(14,22,38,.97)); border: 1px solid rgba(255,255,255,.12);
  box-shadow: 0 30px 80px rgba(0,0,0,.55); display: grid; gap: 14px; text-align: center; animation: rp-pop .3s cubic-bezier(.2,1.4,.4,1); }
@keyframes rp-pop { from { transform: scale(.85); opacity: 0; } }
.rp-card h2 { margin: 0; font-size: clamp(34px, 6vw, 48px); }
.rp-card p { margin: 0; color: #c3cfe2; }
.rp-btns { display: grid; gap: 10px; }
.rp-btns.rp-row { grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); }
.rp-b { min-height: 52px; padding: 0 18px; border-radius: 16px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.07); font-weight: 750; font-size: 16px;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
.rp-b:hover { background: rgba(255,255,255,.13); }
.rp-b:active { transform: scale(.97); }
.rp-b.rp-main { background: var(--acc); color: #0b1a08; border-color: transparent; font-family: 'Big Shoulders Display', 'Arial Narrow', sans-serif; font-weight: 900; font-size: 24px; text-transform: uppercase; letter-spacing: .03em; }
.rp-b.rp-main:hover { filter: brightness(1.08); }
.rp-b[disabled] { opacity: .45; cursor: default; }

/* title */
.rp-title { align-items: center; justify-content: flex-start; gap: 16px; text-align: center; background: radial-gradient(120% 90% at 50% 40%, rgba(6,10,20,.15), rgba(6,10,20,.75)); }
.rp-title > :first-child { margin-top: auto; } .rp-title > :last-child { margin-bottom: auto; }
.rp-logo { font-size: clamp(44px, min(12vw, 16vh), 120px); text-shadow: 0 6px 30px rgba(0,0,0,.5); display: grid; justify-items: center; }
.rp-logo b { color: var(--acc); }
.rp-logo small { font: 700 12px/1 'Archivo', sans-serif; letter-spacing: .3em; opacity: .8; margin-top: 10px; text-transform: uppercase; }
.rp-menu { display: grid; gap: 10px; width: min(360px, 100%); }
.rp-menu .rp-b2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.rp-tot { display: inline-flex; gap: 8px; align-items: center; justify-content: center; font-weight: 750; color: #ffe08a; }
.rp-tot svg { width: 18px; height: 18px; }

/* headers of list screens */
.rp-head { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
.rp-head h2 { margin: 0; font-size: clamp(32px, 5vw, 46px); }
.rp-head .rp-sub { color: #c3cfe2; font-size: 14px; flex-basis: 100%; }
.rp-head .rp-tot { margin-left: auto; }

/* worlds */
.rp-worlds { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.rp-world { position: relative; text-align: left; min-height: 150px; padding: 16px; border-radius: 18px; border: 1px solid rgba(255,255,255,.14); overflow: hidden; display: grid; align-content: end; gap: 6px;
  background: linear-gradient(160deg, var(--c1), var(--c2)); box-shadow: inset 0 -60px 60px -30px rgba(0,0,0,.45); }
.rp-world strong { font-family: 'Big Shoulders Display', 'Arial Narrow', sans-serif; font-weight: 900; font-size: 30px; text-transform: uppercase; line-height: .95; text-shadow: 0 2px 10px rgba(0,0,0,.4); }
.rp-world span { font-size: 13px; opacity: .92; }
.rp-world .rp-wstat { display: flex; gap: 12px; font-weight: 750; font-variant-numeric: tabular-nums; }
.rp-world .rp-wnum { position: absolute; right: 12px; top: 6px; font: 900 64px/1 'Big Shoulders Display', 'Arial Narrow', sans-serif; opacity: .22; }
.rp-world[disabled] { filter: grayscale(.85) brightness(.6); }
.rp-world .rp-lockinfo { display: flex; gap: 6px; align-items: center; font-weight: 750; }

/* levels */
.rp-levels { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 10px; }
.rp-lv { aspect-ratio: 1; border-radius: 18px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.08); display: grid; place-items: center; align-content: center; gap: 4px; padding: 6px; }
.rp-lv:hover { background: rgba(255,255,255,.14); }
.rp-lv b { font: 900 34px/1 'Big Shoulders Display', 'Arial Narrow', sans-serif; }
.rp-lv small { font-size: 11px; opacity: .75; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rp-lv .rp-ls { display: flex; gap: 1px; color: rgba(255,255,255,.2); }
.rp-lv .rp-ls svg { width: 16px; height: 16px; }
.rp-lv .rp-ls .on { color: #ffd23a; }
.rp-lv.rp-done { border-color: var(--acc); }
.rp-lv.rp-next { background: var(--acc); color: #0b1a08; }
.rp-lv[disabled] { opacity: .4; }

/* win dialog */
.rp-wstars { display: flex; justify-content: center; gap: 8px; margin: 4px 0; }
.rp-wstars i { color: rgba(255,255,255,.15); transform: scale(.6); opacity: 0; animation: rp-star .45s cubic-bezier(.2,1.6,.4,1) forwards; }
.rp-wstars i svg { width: 64px; height: 64px; }
.rp-wstars i.on { color: #ffd23a; filter: drop-shadow(0 0 14px rgba(255,200,40,.6)); }
.rp-wstars i:nth-child(2) { animation-delay: .25s; margin-top: -14px; } .rp-wstars i:nth-child(3) { animation-delay: .5s; }
@keyframes rp-star { to { transform: scale(1); opacity: 1; } }
.rp-facts { display: flex; justify-content: center; gap: 18px; flex-wrap: wrap; font-size: 14px; color: #c3cfe2; }
.rp-facts b { color: #fff; font-variant-numeric: tabular-nums; }
.rp-new { color: #7dff9a; font-weight: 750; }

/* achievements and settings */
.rp-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; }
.rp-ach { display: grid; grid-template-columns: 44px 1fr; gap: 10px; align-items: center; padding: 12px; border-radius: 16px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1); }
.rp-ach i { width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; background: rgba(255,255,255,.08); color: rgba(255,255,255,.3); }
.rp-ach.on i { background: #ffd23a; color: #3a2a00; }
.rp-ach strong { display: block; } .rp-ach span { font-size: 13px; color: #c3cfe2; }
.rp-ach:not(.on) strong { opacity: .6; }
.rp-stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; margin-bottom: 14px; }
.rp-stats div { padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,.06); }
.rp-stats b { display: block; font: 900 28px/1 'Big Shoulders Display', 'Arial Narrow', sans-serif; font-variant-numeric: tabular-nums; }
.rp-stats span { font-size: 12px; color: #c3cfe2; }
.rp-set { display: grid; gap: 12px; max-width: 620px; width: 100%; }
.rp-row2 { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px 14px; border-radius: 16px; background: rgba(255,255,255,.06); }
.rp-row2 small { display: block; color: #c3cfe2; font-size: 12px; }
.rp input[type=range] { width: min(200px, 40vw); accent-color: var(--acc); height: 32px; }
.rp select { height: 40px; border-radius: 10px; border: 1px solid rgba(255,255,255,.2); background: #17233a; color: #fff; padding: 0 10px; font: 600 15px 'Archivo', sans-serif; }
.rp-tog { width: 56px; height: 32px; border-radius: 999px; border: 0; background: rgba(255,255,255,.18); position: relative; }
.rp-tog::after { content: ''; position: absolute; top: 4px; left: 4px; width: 24px; height: 24px; border-radius: 50%; background: #fff; transition: left .2s; }
.rp-tog[aria-pressed=true] { background: var(--acc); }
.rp-tog[aria-pressed=true]::after { left: 28px; }
.rp-skins { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
.rp-skin { padding: 10px 6px; border-radius: 14px; border: 2px solid transparent; background: rgba(255,255,255,.06); display: grid; justify-items: center; gap: 6px; font-size: 13px; font-weight: 700; }
.rp-skin i { width: 44px; height: 44px; border-radius: 50%; background: var(--sk); box-shadow: inset -6px -8px 12px rgba(0,0,0,.35), inset 4px 5px 8px rgba(255,255,255,.35); }
.rp-skin[aria-pressed=true] { border-color: var(--acc); }
.rp-skin[disabled] { opacity: .45; }
.rp-skin small { font-weight: 600; opacity: .8; font-size: 11px; }

.rp-toast { position: absolute; left: 50%; top: max(10px, calc(env(safe-area-inset-top, 0px) + 8px)); transform: translate(-50%, -20px); opacity: 0; pointer-events: none; transition: .3s; z-index: 5;
  display: flex; gap: 10px; align-items: center; padding: 10px 16px; border-radius: 14px; background: #ffd23a; color: #2a1f00; font-weight: 750; box-shadow: 0 10px 30px rgba(0,0,0,.4); max-width: calc(100% - 24px); }
.rp-toast.on { opacity: 1; transform: translate(-50%, 0); }
.rp-toast small { display: block; font-weight: 600; opacity: .8; }
.rp-rotate { position: absolute; left: 50%; bottom: max(70px, env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); padding: 8px 14px; border-radius: 12px; background: rgba(10,16,30,.85); font-size: 13px; font-weight: 650; pointer-events: auto; display: flex; gap: 10px; align-items: center; }
.rp-rotate button { border: 0; background: rgba(255,255,255,.15); border-radius: 8px; height: 30px; padding: 0 10px; }
.rp-fps { position: absolute; right: 8px; bottom: 6px; font: 600 11px monospace; opacity: .5; pointer-events: none; }
@media (max-width: 560px), (max-height: 460px) {
  .rp-lvl strong { font-size: 19px; }
  .rp-ib { min-width: 44px; height: 44px; padding: 0 10px; }
  .rp-ib .rp-hl { display: none; }
  .rp-stars i, .rp-stars i svg { width: 22px; height: 22px; }
  .rp-card { padding: 16px; gap: 10px; }
  .rp-wstars i svg { width: 48px; height: 48px; }
}
@media (max-height: 420px) { .rp-lvl span { display: none; } .rp-menu { gap: 8px; } .rp-b { min-height: 46px; } .rp-logo small { margin-top: 6px; } }
@media (prefers-reduced-motion: reduce) { .rp *, .rp *::before, .rp *::after { animation-duration: .01s !important; transition: none !important; } }
`;

export const html = `
<canvas class="rp-cv" id="rp-cv"></canvas>
<canvas class="rp-trail" id="rp-trail" aria-label="Spielfläche: Wischen schneidet Seile, Tippen bedient Schalter"></canvas>
<div class="rp-hud" id="rp-hud" hidden>
  <div class="rp-top">
    <button class="rp-ib" id="rp-pause" type="button" aria-label="Pause">${ICON.pause}</button>
    <div class="rp-lvl"><span id="rp-lnum">Level 1</span><strong id="rp-lname"></strong></div>
    <div class="rp-stars" id="rp-hstars" aria-label="Gesammelte Sterne"><i>${ICON.star}</i><i>${ICON.star}</i><i>${ICON.star}</i></div>
    <div class="rp-sp"></div>
    <button class="rp-ib" id="rp-zoom" type="button" aria-label="Zoom zurücksetzen" hidden>${ICON.zoom}</button>
    <button class="rp-ib" id="rp-hint" type="button" aria-label="Hinweis">${ICON.hint}<span class="rp-hl">Hinweis</span></button>
    <button class="rp-ib" id="rp-restart" type="button" aria-label="Neustart">${ICON.restart}</button>
  </div>
  <div class="rp-tip" id="rp-tip" hidden></div>
  <div class="rp-msg" id="rp-msg" hidden></div>
</div>
<div class="rp-screen rp-title" id="rp-title" hidden></div>
<div class="rp-screen" id="rp-worlds" hidden></div>
<div class="rp-screen" id="rp-levels" hidden></div>
<div class="rp-screen" id="rp-achs" hidden></div>
<div class="rp-screen" id="rp-sets" hidden></div>
<div class="rp-screen rp-modal" id="rp-pausem" hidden></div>
<div class="rp-screen rp-modal" id="rp-winm" hidden></div>
<div class="rp-toast" id="rp-toast"></div>
<div class="rp-rotate" id="rp-rotate" hidden>Querformat zeigt die Levels grösser<button type="button" id="rp-rotok">OK</button></div>
<div class="rp-fps" id="rp-fps" hidden></div>
`;
