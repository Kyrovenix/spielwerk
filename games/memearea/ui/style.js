// All styles of Meme Area. Every class starts with ma- and applies only inside .ma-root, so the
// rest of Spielwerk stays untouched. The style is added when the game starts and removed again.
// Sizes follow the game frame (container queries), not the browser window.
export const CSS = `
.ma-root{--bg:#150c26;--bg2:#1c1033;--panel:#221440;--panel2:#2c1b52;--panel3:#382466;--line:#3d2a6b;--line2:#5a3f96;--fg:#f7f2ff;--fg2:#c4b5e8;--fg3:#8f7fbd;
  --lime:#c6ff3a;--lime-ink:#152000;--pink:#ff3d7f;--pink-ink:#2a0011;--cyan:#3ae0ff;--yellow:#ffd23a;--up:#9dff3a;--down:#ff4d6d;--meh:#9b8fd0;
  --r:16px;--f-d:'Anton','Big Shoulders Display','Arial Narrow',Impact,sans-serif;--f-b:'Archivo','Segoe UI',system-ui,-apple-system,sans-serif;
  position:absolute;inset:0;overflow:hidden;overflow:clip;background:var(--bg);color:var(--fg);font:15px/1.45 var(--f-b);container-type:size;container-name:ma;
  -webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;isolation:isolate}
.ma-root *{box-sizing:border-box}
.ma-root input,.ma-root textarea,.ma-root select{user-select:text;-webkit-user-select:text}
.ma-root button{font:inherit;color:inherit}
.ma-root [hidden]{display:none!important}
.ma-root :focus-visible{outline:3px solid var(--cyan);outline-offset:2px}
.ma-root ::selection{background:var(--pink);color:#fff}
.ma-bg{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background:var(--bg)}
.ma-bg::before{content:'';position:absolute;inset:-40px;will-change:transform;
  background:radial-gradient(circle at 18% 12%,rgba(255,61,127,.18),transparent 38%),radial-gradient(circle at 85% 80%,rgba(198,255,58,.12),transparent 40%),
  radial-gradient(circle,rgba(255,255,255,.07) 1.2px,transparent 1.6px) 0 0/26px 26px;animation:ma-drift 40s linear infinite}
@keyframes ma-drift{to{transform:translate(26px,26px)}}

/* ---------- header ---------- */
.ma-top{position:absolute;left:0;right:0;top:0;height:52px;display:flex;align-items:center;gap:10px;padding:0 12px;background:rgba(21,12,38,.86);
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--line);z-index:5}
.ma-top .ma-logo{font-size:22px;cursor:pointer}
.ma-top-mid{flex:1;min-width:0;display:flex;align-items:center;gap:10px;justify-content:center;font-weight:700;color:var(--fg2);white-space:nowrap;overflow:hidden}
.ma-top-mid b{color:var(--fg)}
.ma-ibtn{width:38px;height:38px;border-radius:12px;border:1px solid var(--line);background:var(--panel);display:grid;place-items:center;cursor:pointer;flex:none;color:var(--fg2)}
.ma-ibtn:hover{border-color:var(--line2);color:var(--fg)}
.ma-ibtn[aria-pressed="true"]{color:var(--lime);border-color:var(--lime)}
.ma-ibtn svg,.ma-btn svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.ma-main{position:absolute;left:0;right:0;top:52px;bottom:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line2) transparent}
.ma-screen{min-height:100%;padding:18px clamp(12px,3cqw,32px) 28px;display:flex;flex-direction:column;gap:16px;animation:ma-in .35s cubic-bezier(.2,.8,.2,1)}
@keyframes ma-in{from{opacity:0;transform:translateY(10px)}}
.ma-wrap{width:100%;max-width:1100px;margin:0 auto;display:flex;flex-direction:column;gap:16px}

/* ---------- logo ---------- */
.ma-logo{display:inline-flex;align-items:baseline;gap:.12em;font:400 1em/1 var(--f-d);text-transform:uppercase;letter-spacing:.02em;transform:rotate(-3deg);white-space:nowrap}
.ma-logo span:first-child{color:var(--lime);text-shadow:.06em .06em 0 var(--pink),-.02em -.02em 0 #000}
.ma-logo span:last-child{color:#fff;background:var(--pink);padding:.02em .16em .06em;border-radius:.12em;box-shadow:.06em .06em 0 #000;transform:rotate(4deg);display:inline-block}
.ma-hero{display:grid;justify-items:center;text-align:center;gap:10px;padding:10px 0 4px}
.ma-hero .ma-logo{font-size:clamp(46px,11cqw,104px);animation:ma-wobble 4s ease-in-out infinite}
.ma-hero p{margin:0;color:var(--fg2);max-width:46ch;font-size:16px}
@keyframes ma-wobble{0%,100%{transform:rotate(-3deg) scale(1)}50%{transform:rotate(-1deg) scale(1.03)}}

/* ---------- buttons ---------- */
.ma-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:14px;border:2px solid var(--line2);
  border-bottom-width:5px;background:var(--panel2);color:var(--fg);font-weight:800;cursor:pointer;text-decoration:none;white-space:nowrap;transition:transform .08s,filter .15s,border-color .15s}
.ma-btn:hover{filter:brightness(1.12)}
.ma-btn:active{transform:translateY(3px);border-bottom-width:2px;margin-top:3px}
.ma-btn:disabled{opacity:.42;cursor:default;filter:none;transform:none}
.ma-btn.pri{background:var(--lime);color:var(--lime-ink);border-color:#7da51a}
.ma-btn.sec{background:var(--pink);color:#fff;border-color:#a0214f}
.ma-btn.cyan{background:var(--cyan);color:#00202a;border-color:#1a8aa3}
.ma-btn.ghost{background:transparent;border-color:var(--line2);border-bottom-width:2px}
.ma-btn.ghost:active{margin-top:0;transform:translateY(1px)}
.ma-btn.danger{background:var(--down);border-color:#a3263f;color:#fff}
.ma-btn.big{min-height:58px;padding:6px 26px;font:400 24px/1.05 var(--f-d);letter-spacing:.03em;text-transform:uppercase;white-space:normal;text-align:center;max-width:100%}
.ma-btn.sm{min-height:34px;padding:0 12px;font-size:13px;border-radius:10px;border-bottom-width:3px}
.ma-btn.sm:active{margin-top:2px;border-bottom-width:1px}
.ma-btn.wide{width:100%}
.ma-linkbtn{border:0;background:none;padding:0;color:var(--cyan);font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px}

/* ---------- panels, menu ---------- */
.ma-panel{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0}
.ma-panel h2,.ma-panel h3{margin:0;font:400 24px/1.05 var(--f-d);letter-spacing:.02em;text-transform:uppercase}
.ma-panel h3{font-size:19px}
.ma-note{margin:0;color:var(--fg2);font-size:13.5px}
.ma-muted{color:var(--fg3)}
.ma-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.ma-row.end{justify-content:flex-end}
.ma-row.between{justify-content:space-between}
.ma-spacer{flex:1}
.ma-menu{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px}
.ma-tile{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:18px 18px 16px;border-radius:18px;border:2px solid var(--line2);border-bottom-width:6px;
  background:var(--panel2);cursor:pointer;text-align:left;transition:transform .12s,border-color .15s;overflow:hidden;min-height:108px}
.ma-tile:hover{transform:translateY(-2px) rotate(-.5deg);border-color:var(--fg3)}
.ma-tile:active{transform:translateY(2px)}
.ma-tile b{font:400 26px/1 var(--f-d);text-transform:uppercase;letter-spacing:.02em}
.ma-tile small{color:var(--fg2);font-size:13.5px;font-weight:600}
.ma-tile .ma-tile-ic{position:absolute;right:10px;bottom:-6px;font-size:58px;opacity:.22;transform:rotate(12deg);pointer-events:none}
.ma-tile.pri{background:linear-gradient(135deg,#d7ff5c,#a8e61c);color:var(--lime-ink);border-color:#6f9614}
.ma-tile.pri small{color:#2f4500}
.ma-tile.sec{background:linear-gradient(135deg,#ff5c95,#e8245f);color:#fff;border-color:#9c1a45}
.ma-tile.sec small{color:#ffe0ea}
.ma-joinbox{display:flex;flex-wrap:wrap;gap:8px;width:100%;position:relative;z-index:1}
.ma-tile.has-form .ma-tile-ic{display:none}
.ma-joinbox .ma-input{flex:1 1 150px;min-width:0;text-transform:uppercase;letter-spacing:.18em;font-weight:800;text-align:center}
.ma-sub{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}

/* ---------- inputs ---------- */
.ma-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.ma-field>span{font:800 11.5px/1.2 var(--f-b);letter-spacing:.1em;text-transform:uppercase;color:var(--fg3)}
.ma-input,.ma-root textarea.ma-input,.ma-root select.ma-input{width:100%;min-height:44px;border-radius:12px;border:2px solid var(--line2);background:var(--bg2);color:var(--fg);padding:8px 12px;font:600 16px/1.35 var(--f-b);outline:none}
.ma-input:focus{border-color:var(--lime)}
.ma-root textarea.ma-input{resize:none;min-height:64px}
.ma-seg{display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:12px;background:var(--bg2);border:1px solid var(--line)}
.ma-seg button{border:0;background:transparent;color:var(--fg2);min-height:34px;padding:0 12px;border-radius:9px;font-weight:800;cursor:pointer}
.ma-seg button[aria-pressed="true"]{background:var(--lime);color:var(--lime-ink)}
.ma-seg button:disabled{opacity:.4;cursor:default}
.ma-chips{display:flex;flex-wrap:wrap;gap:6px}
.ma-chip{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 12px;border-radius:999px;border:2px solid var(--line2);background:transparent;color:var(--fg2);font-weight:750;cursor:pointer;font-size:13.5px}
.ma-chip small{color:var(--fg3);font-weight:700}
.ma-chip[aria-pressed="true"]{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.ma-chip[aria-pressed="true"] small{color:#5a4b85}
.ma-chip:disabled{opacity:.4;cursor:default}
.ma-switchrow{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)}
.ma-switchrow:last-child{border-bottom:0}
.ma-switchrow>span{font-weight:650;min-width:0}
.ma-switchrow small{display:block;color:var(--fg3);font-weight:500;font-size:12.5px}
.ma-switch{flex:none;position:relative;width:50px;height:30px;border-radius:999px;border:0;background:var(--line2);cursor:pointer;transition:background .2s;padding:0}
.ma-switch::after{content:"";position:absolute;top:4px;left:4px;width:22px;height:22px;border-radius:50%;background:var(--fg);transition:transform .2s}
.ma-switch[aria-checked="true"]{background:var(--lime)}
.ma-switch[aria-checked="true"]::after{transform:translateX(20px);background:var(--lime-ink)}
.ma-switch:disabled{opacity:.45;cursor:default}
.ma-range{width:100%;accent-color:var(--lime);height:28px}
.ma-stepper{display:inline-flex;align-items:center;gap:6px}
.ma-stepper button{width:34px;height:34px;border-radius:10px;border:2px solid var(--line2);background:var(--panel2);font-weight:900;cursor:pointer}
.ma-stepper b{min-width:48px;text-align:center;font-variant-numeric:tabular-nums}
.ma-stepper button:disabled{opacity:.35;cursor:default}
.ma-avatars{display:flex;flex-wrap:wrap;gap:6px}
.ma-avatars button{width:40px;height:40px;border-radius:12px;border:2px solid var(--line);background:var(--bg2);font-size:22px;cursor:pointer;display:grid;place-items:center}
.ma-avatars button[aria-pressed="true"]{border-color:var(--lime);background:var(--panel3);transform:scale(1.08)}
.ma-colors{display:flex;flex-wrap:wrap;gap:6px}
.ma-colors button{width:28px;height:28px;border-radius:50%;border:3px solid transparent;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.25)}
.ma-colors button[aria-pressed="true"]{border-color:#fff;transform:scale(1.12)}

/* ---------- players ---------- */
.ma-av{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:var(--c,#c6ff3a);box-shadow:inset 0 -4px 0 rgba(0,0,0,.2);flex:none;position:relative}
.ma-av.sm{width:30px;height:30px;font-size:17px;border-radius:10px}
.ma-av.lg{width:64px;height:64px;font-size:38px;border-radius:20px}
.ma-av .ma-crown{position:absolute;top:-11px;right:-7px;font-size:17px;transform:rotate(18deg);filter:drop-shadow(0 1px 0 #000)}
.ma-players{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));gap:8px}
.ma-player{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;background:var(--panel2);border:2px solid transparent;min-width:0;animation:ma-pop .35s cubic-bezier(.2,1.6,.4,1)}
.ma-player.me{border-color:var(--lime)}
.ma-player.off{opacity:.5}
.ma-player .ma-pn{min-width:0;flex:1}
.ma-player .ma-pn b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-player .ma-pn small{color:var(--fg3);font-weight:650;font-size:12.5px}
.ma-player .ma-ok{color:var(--lime)}
.ma-player .ma-wait{color:var(--fg3)}
.ma-empty-seat{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;border:2px dashed var(--line);color:var(--fg3);font-weight:650;min-height:62px}
@keyframes ma-pop{from{opacity:0;transform:scale(.7)}}
.ma-menu-pop{position:absolute;z-index:40;min-width:200px;background:var(--panel2);border:1px solid var(--line2);border-radius:14px;padding:6px;box-shadow:0 16px 40px rgba(0,0,0,.5);display:flex;flex-direction:column}
.ma-menu-pop button{border:0;background:none;text-align:left;padding:10px 12px;border-radius:10px;font-weight:700;cursor:pointer;color:var(--fg)}
.ma-menu-pop button:hover{background:var(--panel3)}
.ma-menu-pop button.danger{color:var(--down)}

/* ---------- lobby ---------- */
.ma-lobby{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
@container ma (max-width:820px){.ma-lobby{grid-template-columns:minmax(0,1fr)}}
.ma-code{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.ma-code-v{font:400 40px/1 var(--f-d);letter-spacing:.14em;color:var(--lime);background:var(--bg2);border:2px dashed var(--line2);border-radius:14px;padding:8px 16px 6px;text-transform:uppercase}
.ma-badge{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border-radius:999px;font:800 11.5px/1 var(--f-b);letter-spacing:.06em;text-transform:uppercase;background:var(--panel3);color:var(--fg)}
.ma-badge.lime{background:var(--lime);color:var(--lime-ink)}
.ma-badge.pink{background:var(--pink);color:#fff}
.ma-badge.cyan{background:var(--cyan);color:#00202a}
.ma-msg{padding:10px 14px;border-radius:12px;background:rgba(255,210,58,.14);border:1px solid rgba(255,210,58,.4);color:var(--yellow);font-weight:650}
.ma-msg.err{background:rgba(255,77,109,.14);border-color:rgba(255,77,109,.45);color:#ff9cb0}
.ma-cfg{display:flex;flex-direction:column;gap:2px}
.ma-cfg .ma-switchrow{padding:9px 0}
.ma-cfgline{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 0;border-bottom:1px solid var(--line)}
.ma-cfgline>span{font-weight:650}
.ma-countdown{font:400 22px/1 var(--f-d);color:var(--lime);letter-spacing:.04em}

/* ---------- timer ---------- */
.ma-timer{position:relative;height:10px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.ma-timer i{position:absolute;inset:0;transform-origin:left;background:linear-gradient(90deg,var(--lime),var(--cyan));border-radius:inherit}
.ma-timer.low i{background:linear-gradient(90deg,var(--pink),var(--down));animation:ma-blink .5s steps(2) infinite}
@keyframes ma-blink{50%{opacity:.6}}
.ma-clock{display:inline-flex;align-items:center;gap:6px;font:400 22px/1 var(--f-d);font-variant-numeric:tabular-nums;color:var(--fg);min-width:54px;justify-content:flex-end}
.ma-clock.low{color:var(--down);animation:ma-throb .5s ease-in-out infinite alternate}
@keyframes ma-throb{to{transform:scale(1.15)}}

/* ---------- splash ---------- */
.ma-splash{position:absolute;inset:0;z-index:30;display:grid;place-items:center;background:rgba(21,12,38,.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:ma-fade .2s}
.ma-splash-in{display:grid;justify-items:center;gap:12px;text-align:center;padding:20px}
.ma-splash h2{margin:0;font:400 clamp(44px,10cqw,96px)/.95 var(--f-d);text-transform:uppercase;color:var(--lime);text-shadow:.05em .05em 0 var(--pink);animation:ma-slam .55s cubic-bezier(.2,1.6,.4,1)}
.ma-splash p{margin:0;font-size:18px;color:var(--fg2);font-weight:650}
.ma-splash .ma-num{font:400 clamp(90px,24cqw,200px)/1 var(--f-d);color:#fff;animation:ma-slam .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes ma-slam{from{opacity:0;transform:scale(2.4) rotate(-8deg)}}
@keyframes ma-fade{from{opacity:0}}

/* ---------- editor ---------- */
.ma-ed{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,360px);gap:14px;align-items:start;flex:1;min-height:0}
@container ma (max-width:820px){.ma-ed{grid-template-columns:minmax(0,1fr)}}
.ma-ed-stage{position:relative;display:flex;flex-direction:column;gap:10px;min-width:0}
.ma-ed-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ma-ed-head .ma-timer{flex:1;min-width:120px}
.ma-canvas-box{position:relative;align-self:center;max-width:100%;touch-action:none;border-radius:12px;overflow:hidden;background:#000;box-shadow:0 14px 40px rgba(0,0,0,.45);outline:3px solid rgba(255,255,255,.08)}
.ma-canvas-box canvas{display:block;width:100%;height:100%}
.ma-canvas-box.dropping{outline-color:var(--lime)}
.ma-tplname{font-size:12.5px;color:var(--fg3);font-weight:600;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-tools{display:flex;flex-direction:column;gap:10px;min-width:0}
.ma-tools .ma-panel{padding:12px;gap:10px}
.ma-tabs{display:flex;gap:4px;padding:4px;border-radius:12px;background:var(--bg2);border:1px solid var(--line)}
.ma-tabs button{flex:1;border:0;background:transparent;color:var(--fg2);min-height:36px;border-radius:9px;font-weight:800;cursor:pointer}
.ma-tabs button[aria-selected="true"]{background:var(--panel3);color:var(--fg)}
.ma-toolrow{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ma-tools>.ma-toolrow:first-child{gap:4px}
.ma-tools>.ma-toolrow:first-child .ma-tb{padding:0 6px;font-size:13px}
.ma-tools>.ma-toolrow:first-child .ma-spacer{min-width:0}
@container ma (max-width:365px){
  .ma-tools>.ma-toolrow:first-child .ma-tb{padding:0 3px;font-size:12px;min-width:36px}
  .ma-tools>.ma-toolrow:first-child .ma-spacer{display:none}
}
@container ma (max-width:339px){
  .ma-tools>.ma-toolrow:first-child .ma-tb:first-child svg{display:none}
  .ma-tools>.ma-toolrow:first-child{gap:3px}
}
.ma-tb{min-width:40px;height:40px;padding:0 10px;border-radius:11px;border:2px solid var(--line2);background:var(--panel2);display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;font-weight:800;font-size:14px;color:var(--fg)}
.ma-tb[aria-pressed="true"]{background:var(--lime);color:var(--lime-ink);border-color:var(--lime)}
.ma-tb:disabled{opacity:.35;cursor:default}
.ma-tb svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.ma-swatches{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ma-swatches button{width:30px;height:30px;border-radius:9px;border:2px solid rgba(255,255,255,.15);cursor:pointer}
.ma-swatches button[aria-pressed="true"]{outline:3px solid var(--lime);outline-offset:1px}
.ma-swatches input[type=color]{width:34px;height:32px;border:0;padding:0;background:none;cursor:pointer}
.ma-fontlist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;max-height:190px;overflow:auto;padding-right:2px}
.ma-fontlist button{min-height:38px;border-radius:10px;border:2px solid var(--line);background:var(--bg2);color:var(--fg);cursor:pointer;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px}
.ma-fontlist button[aria-pressed="true"]{border-color:var(--lime);background:var(--panel3)}
.ma-layers{display:flex;flex-direction:column;gap:4px;max-height:160px;overflow:auto}
.ma-layers button{display:flex;align-items:center;gap:8px;text-align:left;border:2px solid transparent;background:var(--bg2);border-radius:10px;padding:7px 10px;cursor:pointer;color:var(--fg);font-weight:650;min-width:0}
.ma-layers button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-layers button[aria-pressed="true"]{border-color:var(--lime)}
.ma-sliderline{display:grid;grid-template-columns:86px minmax(0,1fr) 44px;gap:8px;align-items:center;font-size:13px;font-weight:700;color:var(--fg2)}
.ma-sliderline output{text-align:right;font-variant-numeric:tabular-nums;color:var(--fg)}
.ma-submitbar{display:flex;gap:8px;align-items:center}
.ma-submitbar .ma-btn.big{flex:1}
.ma-done{display:grid;justify-items:center;text-align:center;gap:10px;padding:12px}
.ma-done .ma-stamp{font:400 46px/1 var(--f-d);color:var(--lime);transform:rotate(-6deg);border:5px solid var(--lime);border-radius:14px;padding:6px 16px 2px;animation:ma-slam .45s cubic-bezier(.2,1.6,.4,1)}
.ma-progress-av{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.ma-progress-av .ma-av{opacity:.35;transition:opacity .3s,transform .3s}
.ma-progress-av .ma-av.done{opacity:1;transform:scale(1.06)}
.ma-progress-av .ma-av.done::after{content:"✓";position:absolute;right:-5px;bottom:-5px;width:18px;height:18px;border-radius:50%;background:var(--lime);color:var(--lime-ink);font:900 12px/18px var(--f-b);text-align:center}
/* phones: the text field sits on the keyboard, the picture above it */
.ma-kbd .ma-ed-tools-rest{display:none}
.ma-reroll-anim{animation:ma-reroll .5s cubic-bezier(.3,1.4,.5,1)}
@keyframes ma-reroll{0%{transform:rotateY(0) scale(1)}45%{transform:rotateY(90deg) scale(.9);filter:blur(4px)}100%{transform:rotateY(0) scale(1)}}

/* ---------- voting ---------- */
.ma-vote{display:flex;flex-direction:column;gap:12px;align-items:center;flex:1;min-height:0}
.ma-vote-head{width:100%;max-width:900px;display:flex;align-items:center;gap:10px}
.ma-vote-head .ma-timer{flex:1}
.ma-memebox{position:relative;max-width:100%;display:grid;place-items:center}
.ma-memebox canvas{display:block;max-width:100%;border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.5);background:#000}
.ma-memebox.enter{animation:ma-card .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes ma-card{from{opacity:0;transform:translateX(60px) rotate(6deg) scale(.9)}}
.ma-vbtns{display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap}
.ma-vbtn{width:84px;height:72px;border-radius:20px;border:3px solid var(--line2);border-bottom-width:7px;background:var(--panel2);cursor:pointer;display:grid;place-items:center;transition:transform .1s,background .15s;position:relative}
.ma-vbtn svg{width:34px;height:34px;fill:currentColor;stroke:none}
.ma-vbtn.up{color:var(--up)}.ma-vbtn.down{color:var(--down)}.ma-vbtn.meh{color:var(--meh);width:64px;height:60px}
.ma-vbtn[aria-pressed="true"].up{background:var(--up);color:#163000;border-color:#5f9c14;animation:ma-boing .35s}
.ma-vbtn[aria-pressed="true"].down{background:var(--down);color:#fff;border-color:#9c2038;animation:ma-boing .35s}
.ma-vbtn[aria-pressed="true"].meh{background:var(--meh);color:#1a1236;border-color:#6556a3;animation:ma-boing .35s}
.ma-vbtn:disabled{opacity:.3;cursor:default}
.ma-vbtn:active:not(:disabled){transform:translateY(4px);border-bottom-width:3px}
@keyframes ma-boing{30%{transform:scale(1.18) rotate(-4deg)}60%{transform:scale(.95)}}
.ma-buddy{display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:0 16px;border-radius:16px;border:3px dashed var(--yellow);background:transparent;color:var(--yellow);font-weight:900;cursor:pointer}
.ma-buddy[aria-pressed="true"]{background:var(--yellow);color:#2b2100;border-style:solid;animation:ma-boing .35s}
.ma-buddy:disabled{opacity:.35;cursor:default}
.ma-dots{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.ma-dots i{width:10px;height:10px;border-radius:50%;background:var(--line2)}
.ma-dots i.on{background:var(--lime);transform:scale(1.3)}
.ma-dots i.done{background:var(--fg3)}
.ma-keys{font-size:12px;color:var(--fg3);text-align:center}
.ma-burst{position:absolute;pointer-events:none;font-size:30px;animation:ma-burst 1.1s ease-out forwards;z-index:20}
@keyframes ma-burst{0%{opacity:0;transform:translate(0,0) scale(.4)}15%{opacity:1;transform:translate(0,-10px) scale(1.2)}100%{opacity:0;transform:translate(var(--dx,0),-120px) scale(.9) rotate(var(--rot,0deg))}}
.ma-reacts{display:flex;gap:4px;justify-content:center;flex-wrap:wrap}
.ma-reacts button{width:40px;height:40px;border-radius:12px;border:1px solid var(--line);background:var(--panel);font-size:20px;cursor:pointer}
.ma-reacts button:active{transform:scale(.9)}
.ma-rx-layer{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:25}
.ma-rx{position:absolute;bottom:20px;font-size:34px;animation:ma-rise 2.4s ease-out forwards}
.ma-rx small{display:block;font:800 10px/1 var(--f-b);color:#fff;text-align:center;text-shadow:0 1px 2px #000}
@keyframes ma-rise{0%{opacity:0;transform:translateY(20px) scale(.6)}10%{opacity:1;transform:translateY(0) scale(1.1)}100%{opacity:0;transform:translateY(-260px) translateX(var(--dx,0)) scale(1)}}

/* ---------- results ---------- */
.ma-res{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start}
@container ma (max-width:860px){.ma-res{grid-template-columns:minmax(0,1fr)}}
.ma-rlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:12px}
.ma-rmeme{position:relative;display:flex;flex-direction:column;min-width:0;gap:8px;background:var(--panel2);border-radius:16px;padding:10px;border:2px solid transparent;animation:ma-pop .4s cubic-bezier(.2,1.5,.4,1) both}
.ma-rmeme.top{border-color:var(--yellow);box-shadow:0 0 0 4px rgba(255,210,58,.15)}
.ma-rmeme canvas{width:100%;height:auto;border-radius:10px;background:#000;display:block;cursor:zoom-in}
.ma-rmeme .ma-rhead{display:flex;align-items:center;gap:8px;min-width:0}
.ma-rmeme .ma-rhead b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-pts{font:400 24px/1 var(--f-d);font-variant-numeric:tabular-nums;letter-spacing:.02em}
.ma-pts.pos{color:var(--up)}.ma-pts.neg{color:var(--down)}.ma-pts.zero{color:var(--fg2)}
.ma-place{position:absolute;top:-10px;left:-8px;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font:400 18px/1 var(--f-d);background:var(--panel3);border:3px solid var(--bg);z-index:2}
.ma-place.p1{background:var(--yellow);color:#2b2100}.ma-place.p2{background:#d5dbe6;color:#20242c}.ma-place.p3{background:#e0a06a;color:#2b1500}
.ma-vbar{display:flex;height:8px;border-radius:99px;overflow:hidden;background:var(--line)}
.ma-vbar i{display:block;height:100%}
.ma-vbar .u{background:var(--up)}.ma-vbar .m{background:var(--meh)}.ma-vbar .d{background:var(--down)}
.ma-rmeta{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12.5px;color:var(--fg2);font-weight:700}
.ma-board{display:flex;flex-direction:column;gap:6px}
.ma-brow{position:relative;display:grid;grid-template-columns:30px 34px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 10px;border-radius:12px;background:var(--panel2);transition:transform .6s cubic-bezier(.2,.9,.3,1)}
.ma-brow.me{outline:2px solid var(--lime)}
.ma-brow .ma-rk{font:400 20px/1 var(--f-d);color:var(--fg3);text-align:center}
.ma-brow .ma-rk.r1{color:var(--yellow)}
.ma-brow .ma-bn{min-width:0}
.ma-brow .ma-bn b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-brow .ma-bn small{color:var(--fg3);font-weight:700;font-size:12px}
.ma-brow .ma-bt{font:400 22px/1 var(--f-d);font-variant-numeric:tabular-nums;text-align:right}
.ma-delta{font:800 13px/1 var(--f-b);padding:3px 7px;border-radius:8px;animation:ma-pop .5s .3s both}
.ma-delta.pos{background:rgba(157,255,58,.18);color:var(--up)}.ma-delta.neg{background:rgba(255,77,109,.18);color:var(--down)}
.ma-move{font-size:12px;font-weight:900;margin-left:4px}
.ma-move.up{color:var(--up)}.ma-move.down{color:var(--down)}

/* ---------- final ---------- */
.ma-podium{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:end;max-width:640px;margin:0 auto;width:100%}
.ma-pod{display:grid;justify-items:center;gap:6px;text-align:center;min-width:0;animation:ma-rise-pod .8s cubic-bezier(.2,1.2,.4,1) both}
.ma-pod:nth-child(1){animation-delay:.6s}.ma-pod:nth-child(2){animation-delay:1.1s}.ma-pod:nth-child(3){animation-delay:.2s}
@keyframes ma-rise-pod{from{opacity:0;transform:translateY(60px)}}
.ma-pod b{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px}
.ma-pod .ma-pts{font-size:20px}
.ma-pod-b{width:100%;border-radius:14px 14px 0 0;display:grid;place-items:center;font:400 46px/1 var(--f-d);color:#1a1236;box-shadow:inset 0 -8px 0 rgba(0,0,0,.18)}
.ma-pod.p1 .ma-pod-b{height:130px;background:linear-gradient(180deg,#ffe27a,var(--yellow))}
.ma-pod.p2 .ma-pod-b{height:96px;background:linear-gradient(180deg,#eef1f6,#c9d0dc)}
.ma-pod.p3 .ma-pod-b{height:72px;background:linear-gradient(180deg,#f0bb8c,#d58a52)}
.ma-pod.empty{opacity:.35}
.ma-winner{text-align:center;font:400 clamp(30px,6cqw,54px)/1.02 var(--f-d);text-transform:uppercase;letter-spacing:.02em;margin:0}
.ma-winner em{font-style:normal;color:var(--lime)}
.ma-best{display:grid;grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:14px;align-items:center}
.ma-best>div:first-child{display:grid;place-items:center;min-width:0}
@container ma (max-width:560px){.ma-best{grid-template-columns:minmax(0,1fr)}}
.ma-best canvas{width:100%;border-radius:12px;background:#000}
.ma-confetti{position:absolute;inset:0;pointer-events:none;z-index:28}

/* ---------- dialogs, toasts ---------- */
.ma-modal{position:absolute;inset:0;z-index:50;display:grid;place-items:center;padding:14px;background:rgba(10,5,20,.72);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);animation:ma-fade .15s}
.ma-dialog{width:min(100%,520px);max-height:100%;overflow:auto;background:var(--panel);border:1px solid var(--line2);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px;box-shadow:0 30px 80px rgba(0,0,0,.6);animation:ma-pop .25s cubic-bezier(.2,1.4,.4,1)}
.ma-dialog.wide{width:min(100%,860px)}
.ma-dialog h2{margin:0;font:400 28px/1 var(--f-d);text-transform:uppercase;letter-spacing:.02em}
.ma-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ma-toasts{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;width:max-content;max-width:calc(100% - 24px)}
.ma-toast{background:var(--fg);color:var(--bg);padding:10px 16px;border-radius:12px;font-weight:750;box-shadow:0 10px 30px rgba(0,0,0,.4);animation:ma-toast .25s cubic-bezier(.2,1.4,.4,1);max-width:100%}
.ma-toast.warn{background:var(--yellow);color:#2b2100}
.ma-toast.err{background:var(--down);color:#fff}
@keyframes ma-toast{from{opacity:0;transform:translateY(16px) scale(.9)}}
.ma-netbar{position:absolute;left:0;right:0;top:52px;z-index:6;background:var(--yellow);color:#2b2100;text-align:center;font-weight:800;font-size:13px;padding:5px 10px}
.ma-spin{width:22px;height:22px;border-radius:50%;border:3px solid rgba(255,255,255,.2);border-top-color:var(--lime);animation:ma-spin .8s linear infinite;display:inline-block;vertical-align:middle;flex:none}
@keyframes ma-spin{to{transform:rotate(360deg)}}
.ma-radar{position:relative;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,rgba(198,255,58,.18) 0 2px,transparent 3px),repeating-radial-gradient(circle,transparent 0 24px,rgba(198,255,58,.18) 25px 26px);border:2px solid rgba(198,255,58,.35);overflow:hidden;margin:0 auto}
.ma-radar::after{content:"";position:absolute;inset:0;background:conic-gradient(from 0deg,rgba(198,255,58,.45),transparent 25%);animation:ma-spin 1.6s linear infinite}
.ma-credit{font-size:11.5px;color:var(--fg3);line-height:1.35}
.ma-credit a{color:var(--fg2)}
.ma-list{display:flex;flex-direction:column;gap:8px}
.ma-item{display:grid;grid-template-columns:72px minmax(0,1fr) auto;gap:12px;align-items:center;padding:8px;border-radius:12px;background:var(--panel2)}
.ma-item img{width:72px;height:54px;object-fit:cover;border-radius:8px;background:#000}
.ma-item small{display:block;color:var(--fg3);font-size:12px}
.ma-upprev{display:grid;place-items:center;min-height:160px;border:2px dashed var(--line2);border-radius:14px;background:var(--bg2);padding:10px;cursor:pointer;text-align:center;color:var(--fg2);font-weight:700}
.ma-upprev img{max-width:100%;max-height:260px;border-radius:8px}
.ma-help-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px}
.ma-help-steps div{background:var(--panel2);border-radius:14px;padding:12px}
.ma-help-steps b{display:block;font:400 19px/1.1 var(--f-d);text-transform:uppercase;color:var(--lime);margin-bottom:4px}
.ma-help-steps p{margin:0;color:var(--fg2);font-size:14px}
.ma-kv{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 14px;font-size:14px}
.ma-kv dt{font-weight:800}.ma-kv dd{margin:0;color:var(--fg2)}
.ma-credits{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:8px;max-height:50vh;overflow:auto}
.ma-credits>div{display:grid;grid-template-columns:64px minmax(0,1fr);gap:8px;align-items:center;background:var(--panel2);border-radius:10px;padding:6px}
.ma-credits img{width:64px;height:48px;object-fit:cover;border-radius:6px;background:#000}
.ma-preview{position:absolute;inset:0;z-index:55;display:grid;place-items:center;background:rgba(5,2,12,.9);padding:16px;cursor:zoom-out}
.ma-preview canvas{min-width:0;min-height:0;max-width:100%;max-height:100%;object-fit:contain;border-radius:12px}

/* ---------- small frames (phones) ---------- */
@container ma (max-width:560px){
  .ma-top{height:48px;padding:0 8px;gap:6px}.ma-main{top:48px}.ma-netbar{top:48px}
  .ma-top .ma-logo{font-size:18px}
  .ma-top-mid{gap:6px}.ma-mid-opt{display:none}.ma-top-help{display:none}
  .ma-top-mid .ma-clock{font-size:18px;min-width:0;flex-shrink:0}
  .ma-top-mid .ma-clock:empty{display:none}
  .ma-top-mid .ma-badge{padding:0 6px;font-size:11px;letter-spacing:.02em}
  .ma-ibtn{width:34px;height:34px}
  .ma-screen{padding:12px 10px 20px;gap:12px}
  .ma-btn.big{min-height:52px;font-size:21px;padding:0 18px}
  .ma-vbtn{width:72px;height:64px}
  .ma-code-v{font-size:32px}
  .ma-tile{min-height:92px;padding:14px}
  .ma-tile b{font-size:22px}
  .ma-sliderline{grid-template-columns:74px minmax(0,1fr) 40px}
}
@container ma (max-width:365px){
  .ma-top:has(.ma-clock) .ma-logo{font-size:14px}
  .ma-top-mid:has(.ma-clock){flex-direction:column;gap:1px}
  .ma-top-mid .ma-badge{height:18px;font-size:10px;letter-spacing:0}
}
@container ma (max-height:520px){.ma-hero .ma-logo{font-size:44px}.ma-hero p{display:none}}

/* ---------- less motion ---------- */
.ma-root.ma-calm *,.ma-root.ma-calm *::before,.ma-root.ma-calm *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important}
.ma-root.ma-calm .ma-bg::before{animation:none}
.ma-root.ma-calm .ma-pod,.ma-root.ma-calm .ma-rmeme{animation-delay:0s!important}
`;
