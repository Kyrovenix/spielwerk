// Styles of the game UI; everything scales with --u (10 px at 1600 x 900).
export const CSS = `
.ox{position:absolute;inset:0;overflow:hidden;background:#05060a;color:#eef3fb;font-family:'Saira','Archivo',system-ui,sans-serif;font-stretch:100%;user-select:none;-webkit-user-select:none;--u:10px;--acc:#ff3b1f;--acc2:#3fb6ff;--gold:#ffd23a;--ok:#3fd18b;--bad:#ff5a4d;--panel:rgba(12,14,20,.78);--panel2:rgba(22,26,36,.9);--line:rgba(255,255,255,.12);--dim:#97a3b6;-webkit-tap-highlight-color:transparent;touch-action:none}
.ox *{box-sizing:border-box}
.ox-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;outline:none}
.ox-ui,.ox-hudl{position:absolute;inset:0;pointer-events:none}
.ox-ui>*{pointer-events:auto}
.ox-scr{position:absolute;inset:0;display:none;padding:calc(var(--u)*2.4) calc(var(--u)*3)}
.ox-scr.on{display:block;animation:oxIn .28s ease}
@keyframes oxIn{from{opacity:0;transform:translateX(calc(var(--u)*-1.5))}to{opacity:1;transform:none}}
.ox h1,.ox h2,.ox h3{margin:0;font-style:italic;font-weight:900;text-transform:uppercase;letter-spacing:.01em;line-height:.95}
.ox-logo{font-style:italic;font-weight:900;text-transform:uppercase;line-height:.85;letter-spacing:-.01em}
.ox-logo b{color:var(--acc);font-weight:900}
.ox-logo i{font-style:italic;-webkit-text-stroke:calc(var(--u)*.12) #fff;color:transparent}
.ox-dim{color:var(--dim)}
.ox-row{display:flex;gap:calc(var(--u)*1);align-items:center}
.ox-col{display:flex;flex-direction:column;gap:calc(var(--u)*1)}
.ox-sp{flex:1}
.ox-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:calc(var(--u)*.8);min-height:calc(var(--u)*4.4);padding:0 calc(var(--u)*2.6);border:0;outline:0;cursor:pointer;color:#fff;background:var(--panel2);font:italic 800 calc(var(--u)*1.7)/1 'Saira',sans-serif;text-transform:uppercase;letter-spacing:.03em;clip-path:polygon(calc(var(--u)*1.1) 0,100% 0,calc(100% - var(--u)*1.1) 100%,0 100%);transition:background .12s,transform .12s,color .12s}
.ox-btn:hover,.ox-btn:focus-visible,.ox-btn.foc{background:#2b3346}
.ox-btn.pri{background:var(--acc)}
.ox-btn.pri:hover,.ox-btn.pri:focus-visible{background:#ff5a3a}
.ox-btn:focus-visible{transform:translateX(calc(var(--u)*.4))}
.ox-btn[disabled]{opacity:.38;cursor:default}
.ox-btn.sm{min-height:calc(var(--u)*3.2);font-size:calc(var(--u)*1.3);padding:0 calc(var(--u)*1.8)}
.ox-btn .g{display:inline-grid;place-items:center;min-width:calc(var(--u)*2.2);height:calc(var(--u)*2.2);padding:0 calc(var(--u)*.4);border-radius:calc(var(--u)*.4);background:rgba(255,255,255,.16);font:700 calc(var(--u)*1.15)/1 'Archivo',sans-serif;font-style:normal}
.ox-panel{background:var(--panel);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--line);clip-path:polygon(0 0,calc(100% - var(--u)*1.8) 0,100% calc(var(--u)*1.8),100% 100%,calc(var(--u)*1.8) 100%,0 calc(100% - var(--u)*1.8));padding:calc(var(--u)*1.8)}
.ox-top{position:absolute;left:0;right:0;top:0;height:calc(var(--u)*6.4);display:flex;align-items:center;gap:calc(var(--u)*1.6);padding:0 calc(var(--u)*3);background:linear-gradient(180deg,rgba(5,6,10,.9),rgba(5,6,10,0));z-index:3}
.ox-top .ox-logo{font-size:calc(var(--u)*3)}
.ox-chip{display:inline-flex;align-items:center;gap:calc(var(--u)*.7);height:calc(var(--u)*3.6);padding:0 calc(var(--u)*1.4);background:var(--panel);border:1px solid var(--line);font:italic 800 calc(var(--u)*1.6)/1 'Saira';clip-path:polygon(calc(var(--u)*.8) 0,100% 0,calc(100% - var(--u)*.8) 100%,0 100%)}
.ox-chip i{font-style:normal;font-size:calc(var(--u)*1.7)}
.ox-cr{color:#ffd23a}.ox-tk{color:#3fb6ff}
.ox-lvl{display:flex;align-items:center;gap:calc(var(--u)*1)}
.ox-lvl .n{display:grid;place-items:center;width:calc(var(--u)*3.6);height:calc(var(--u)*3.6);background:var(--acc);font:italic 900 calc(var(--u)*1.7)/1 'Saira';clip-path:polygon(25% 0,100% 0,75% 100%,0 100%)}
.ox-lvl .b{width:calc(var(--u)*14);height:calc(var(--u)*.6);background:rgba(255,255,255,.15)}
.ox-lvl .b i{display:block;height:100%;background:var(--acc2)}
.ox-lvl .nm{font:italic 800 calc(var(--u)*1.6)/1 'Saira';text-transform:uppercase}
/* hub */
.ox-tiles{position:absolute;left:calc(var(--u)*3);top:calc(var(--u)*8.4);width:calc(var(--u)*56);display:grid;grid-template-columns:1fr 1fr;gap:calc(var(--u)*1.2)}
.ox-tile{position:relative;display:flex;flex-direction:column;justify-content:flex-end;min-height:calc(var(--u)*15);padding:calc(var(--u)*1.8) calc(var(--u)*2.4);border:0;cursor:pointer;color:#fff;text-align:left;background:linear-gradient(135deg,rgba(28,32,44,.92),rgba(12,14,20,.86));clip-path:polygon(calc(var(--u)*2) 0,100% 0,calc(100% - var(--u)*2) 100%,0 100%);overflow:hidden;transition:transform .14s,background .14s}
.ox-tile.big{grid-column:span 2;min-height:calc(var(--u)*19)}
.ox-tile::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 85% 20%,var(--tc,var(--acc)) 0,transparent 60%);opacity:.32;transition:opacity .14s}
.ox-tile:hover,.ox-tile:focus-visible{transform:translateX(calc(var(--u)*.6));outline:0;background:linear-gradient(135deg,rgba(40,46,62,.95),rgba(18,20,28,.9))}
.ox-tile:hover::before,.ox-tile:focus-visible::before{opacity:.65}
.ox-tile:focus-visible{box-shadow:inset 0 calc(var(--u)*-.5) 0 var(--tc,var(--acc))}
.ox-tile h2{position:relative;font-size:calc(var(--u)*3.6)}
.ox-tile.big h2{font-size:calc(var(--u)*5)}
.ox-tile p{position:relative;margin:calc(var(--u)*.5) 0 0;color:#c9d3e2;font:600 calc(var(--u)*1.35)/1.3 'Archivo',sans-serif}
.ox-tile .tag{position:absolute;right:calc(var(--u)*3);top:calc(var(--u)*1.4);font:italic 800 calc(var(--u)*1.2)/1 'Saira';text-transform:uppercase;letter-spacing:.08em;color:var(--tc,var(--acc))}
.ox-tile .ic{position:absolute;right:calc(var(--u)*2.6);bottom:calc(var(--u)*1.2);font-size:calc(var(--u)*6);opacity:.18}
.ox-carcard{position:absolute;right:calc(var(--u)*3);bottom:calc(var(--u)*2.6);width:calc(var(--u)*46)}
.ox-carcard h2{font-size:calc(var(--u)*4.2)}
.ox-cls{display:inline-grid;place-items:center;min-width:calc(var(--u)*3.2);height:calc(var(--u)*3.2);padding:0 calc(var(--u)*.6);font:italic 900 calc(var(--u)*2)/1 'Saira';color:#0b0c10;background:var(--cc,#9aa4b2);clip-path:polygon(22% 0,100% 0,78% 100%,0 100%)}
.ox-stars{color:var(--gold);letter-spacing:.08em;font-size:calc(var(--u)*1.8)}
.ox-stars s{text-decoration:none;color:rgba(255,255,255,.2)}
.ox-rank{font:italic 900 calc(var(--u)*2.4)/1 'Saira'}
.ox-rank small{font-size:.5em;color:var(--dim);letter-spacing:.1em;margin-right:calc(var(--u)*.4)}
.ox-fuel{display:flex;gap:calc(var(--u)*.35)}
.ox-fuel i{width:calc(var(--u)*1.6);height:calc(var(--u)*.9);background:rgba(255,255,255,.14);transform:skewX(-18deg)}
.ox-fuel i.on{background:var(--ok)}
.ox-tasks{position:absolute;left:calc(var(--u)*3);bottom:calc(var(--u)*2.6);width:calc(var(--u)*56);display:flex;gap:calc(var(--u)*1)}
.ox-task{flex:1;padding:calc(var(--u)*1) calc(var(--u)*1.2);background:var(--panel);border:1px solid var(--line);font:600 calc(var(--u)*1.15)/1.25 'Archivo';min-width:0}
.ox-task b{display:block;font:italic 800 calc(var(--u)*1.3)/1 'Saira';text-transform:uppercase;margin-bottom:calc(var(--u)*.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ox-pbar{height:calc(var(--u)*.5);background:rgba(255,255,255,.12);margin-top:calc(var(--u)*.6)}
.ox-pbar i{display:block;height:100%;background:var(--acc2)}
.ox-pbar.done i{background:var(--ok)}
/* titled pages */
.ox-page{position:absolute;inset:calc(var(--u)*7.4) calc(var(--u)*3) calc(var(--u)*7) calc(var(--u)*3);display:flex;flex-direction:column;gap:calc(var(--u)*1.4)}
.ox-ph{display:flex;align-items:flex-end;gap:calc(var(--u)*2)}
.ox-ph h1{font-size:calc(var(--u)*5.6)}
.ox-ph .ox-dim{font:600 calc(var(--u)*1.4)/1.3 'Archivo';max-width:calc(var(--u)*70)}
.ox-tabs{display:flex;gap:calc(var(--u)*.6);flex-wrap:wrap}
.ox-tab{height:calc(var(--u)*3.6);padding:0 calc(var(--u)*1.8);border:0;cursor:pointer;color:var(--dim);background:var(--panel);font:italic 800 calc(var(--u)*1.4)/1 'Saira';text-transform:uppercase;clip-path:polygon(calc(var(--u)*.8) 0,100% 0,calc(100% - var(--u)*.8) 100%,0 100%)}
.ox-tab.on{background:#fff;color:#0b0c10}
.ox-tab:focus-visible{outline:0;background:var(--acc);color:#fff}
.ox-tab.lock{opacity:.4}
.ox-foot{position:absolute;left:calc(var(--u)*3);right:calc(var(--u)*3);bottom:calc(var(--u)*2);display:flex;gap:calc(var(--u)*1.2);align-items:center;z-index:3}
.ox-hint{display:inline-flex;align-items:center;gap:calc(var(--u)*.6);font:700 calc(var(--u)*1.2)/1 'Archivo';color:var(--dim)}
.ox-hint .g{display:inline-grid;place-items:center;min-width:calc(var(--u)*2.2);height:calc(var(--u)*2.2);padding:0 calc(var(--u)*.4);border-radius:calc(var(--u)*.4);background:rgba(255,255,255,.14);color:#fff}
.ox-split{flex:1;display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:calc(var(--u)*1.6);min-height:0}
.ox-split.car{grid-template-columns:minmax(0,.95fr) minmax(0,1.1fr) minmax(0,1fr)}
.ox-scroll{overflow-y:auto;overflow-x:hidden;min-height:0;scrollbar-width:thin;scrollbar-color:#3a4256 transparent;padding-right:calc(var(--u)*.6)}
.ox-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(calc(var(--u)*20),1fr));gap:calc(var(--u)*1)}
.ox-card{position:relative;display:flex;flex-direction:column;gap:calc(var(--u)*.5);padding:calc(var(--u)*1.3) calc(var(--u)*1.5);min-height:calc(var(--u)*12);border:1px solid var(--line);cursor:pointer;text-align:left;color:#fff;background:linear-gradient(160deg,rgba(26,30,42,.9),rgba(12,14,20,.86));clip-path:polygon(0 0,calc(100% - var(--u)*1.4) 0,100% calc(var(--u)*1.4),100% 100%,0 100%);transition:transform .12s,border-color .12s}
.ox-card:hover,.ox-card:focus-visible,.ox-card.sel{outline:0;border-color:var(--acc);transform:translateY(calc(var(--u)*-.3))}
.ox-card.sel{background:linear-gradient(160deg,rgba(60,26,22,.95),rgba(20,14,16,.9))}
.ox-card.lock{opacity:.45}
.ox-card .n{font:italic 900 calc(var(--u)*1.2)/1 'Saira';color:var(--dim);letter-spacing:.1em}
.ox-card h3{font-size:calc(var(--u)*2)}
.ox-card .m{font:700 calc(var(--u)*1.15)/1.25 'Archivo';color:#c9d3e2}
.ox-card .bot{margin-top:auto;display:flex;align-items:center;gap:calc(var(--u)*.8)}
.ox-det{display:flex;flex-direction:column;gap:calc(var(--u)*1.1);min-height:0}
.ox-det h2{font-size:calc(var(--u)*3.6)}
.ox-kv{display:grid;grid-template-columns:auto 1fr;gap:calc(var(--u)*.6) calc(var(--u)*1.6);font:600 calc(var(--u)*1.35)/1.3 'Archivo'}
.ox-kv dt{color:var(--dim)}.ox-kv dd{margin:0;text-align:right;font-weight:700}
.ox-rw{display:flex;flex-wrap:wrap;gap:calc(var(--u)*.6)}
.ox-rw span{padding:calc(var(--u)*.5) calc(var(--u)*1);background:rgba(255,255,255,.08);font:italic 800 calc(var(--u)*1.3)/1 'Saira'}
.ox-stat{display:grid;grid-template-columns:calc(var(--u)*15) 1fr calc(var(--u)*8) auto;align-items:center;gap:calc(var(--u)*1);font:700 calc(var(--u)*1.3)/1 'Archivo'}
.ox-stat .bar{position:relative;height:calc(var(--u)*1.1);background:rgba(255,255,255,.08);transform:skewX(-18deg)}
.ox-stat .bar i{position:absolute;left:0;top:0;bottom:0;background:var(--acc2)}
.ox-stat .bar u{position:absolute;left:0;top:0;bottom:0;background:rgba(255,255,255,.18)}
.ox-stat .v{font:italic 800 calc(var(--u)*1.6)/1 'Saira';text-align:right}
.ox-pips{display:flex;gap:2px}.ox-pips i{width:calc(var(--u)*.55);height:calc(var(--u)*1.1);background:rgba(255,255,255,.14)}.ox-pips i.on{background:var(--acc2)}.ox-pips i.cap{background:rgba(255,255,255,.3)}
.ox-list{display:flex;flex-direction:column;gap:calc(var(--u)*.5)}
.ox-li{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:calc(var(--u)*1.2);padding:calc(var(--u)*.9) calc(var(--u)*1.2);border:1px solid transparent;background:rgba(255,255,255,.04);cursor:pointer;color:#fff;text-align:left;font:600 calc(var(--u)*1.3)/1.2 'Archivo'}
.ox-li:hover,.ox-li:focus-visible,.ox-li.sel{outline:0;border-color:var(--acc);background:rgba(255,59,31,.12)}
.ox-li.lock{opacity:.55}
.ox-li b{font:italic 800 calc(var(--u)*1.6)/1 'Saira';text-transform:uppercase}
.ox-swatches{display:flex;flex-wrap:wrap;gap:calc(var(--u)*.6)}
.ox-sw{width:calc(var(--u)*3.4);height:calc(var(--u)*3.4);border:2px solid rgba(255,255,255,.2);cursor:pointer;background:var(--c);clip-path:polygon(22% 0,100% 0,78% 100%,0 100%)}
.ox-sw.on,.ox-sw:focus-visible{outline:0;border-color:#fff;box-shadow:inset 0 0 0 3px #fff}
.ox-opt{display:grid;grid-template-columns:1fr auto;align-items:center;gap:calc(var(--u)*1.6);padding:calc(var(--u)*.7) calc(var(--u)*1.2);background:rgba(255,255,255,.035);border:1px solid transparent;font:600 calc(var(--u)*1.35)/1.2 'Archivo'}
.ox-opt:focus-within{border-color:var(--acc)}
.ox-sel{display:flex;align-items:center;gap:calc(var(--u)*.6)}
.ox-sel button{width:calc(var(--u)*3);height:calc(var(--u)*3);border:0;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;font:900 calc(var(--u)*1.4)/1 'Archivo'}
.ox-sel button:focus-visible{outline:0;background:var(--acc)}
.ox-sel span{min-width:calc(var(--u)*17);text-align:center;font:italic 800 calc(var(--u)*1.4)/1 'Saira';text-transform:uppercase}
.ox-input{height:calc(var(--u)*4);padding:0 calc(var(--u)*1.2);background:rgba(0,0,0,.4);border:1px solid var(--line);color:#fff;font:italic 800 calc(var(--u)*1.8)/1 'Saira';text-transform:uppercase;letter-spacing:.12em;width:calc(var(--u)*20)}
.ox-input:focus{outline:0;border-color:var(--acc)}
/* overlays */
.ox-ov{position:absolute;inset:0;display:grid;place-items:center;background:rgba(3,4,8,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:20;animation:oxFade .2s}
@keyframes oxFade{from{opacity:0}}
.ox-modal{min-width:calc(var(--u)*50);max-width:calc(var(--u)*90);display:flex;flex-direction:column;gap:calc(var(--u)*1.6);padding:calc(var(--u)*3)}
.ox-modal h2{font-size:calc(var(--u)*4)}
.ox-modal p{margin:0;font:600 calc(var(--u)*1.5)/1.45 'Archivo';color:#d2dbe8}
.ox-toast{position:absolute;left:50%;top:calc(var(--u)*8);transform:translateX(-50%);z-index:30;display:flex;flex-direction:column;gap:calc(var(--u)*.6);pointer-events:none}
.ox-toast div{padding:calc(var(--u)*1) calc(var(--u)*2.2);background:#eef3fb;color:#0b0c10;font:italic 800 calc(var(--u)*1.5)/1 'Saira';text-transform:uppercase;clip-path:polygon(calc(var(--u)*1) 0,100% 0,calc(100% - var(--u)*1) 100%,0 100%);animation:oxToast 2.8s forwards}
@keyframes oxToast{0%{opacity:0;transform:translateY(-10px)}8%{opacity:1;transform:none}85%{opacity:1}100%{opacity:0}}
.ox-boot{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#1a0c0a,#05060a 70%);z-index:40}
.ox-boot .ox-logo{font-size:calc(var(--u)*11);text-align:center}
.ox-boot p{text-align:center;font:600 calc(var(--u)*1.5)/1.4 'Archivo';color:var(--dim);margin-top:calc(var(--u)*2)}
.ox-load{width:calc(var(--u)*40);height:calc(var(--u)*.5);background:rgba(255,255,255,.1);margin:calc(var(--u)*2) auto 0}
.ox-load i{display:block;height:100%;width:0;background:var(--acc);transition:width .2s}
.ox-title{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding-left:calc(var(--u)*8)}
.ox-title .ox-logo{font-size:calc(var(--u)*15)}
.ox-title .press{margin-top:calc(var(--u)*4);font:italic 800 calc(var(--u)*2.2)/1 'Saira';text-transform:uppercase;letter-spacing:.14em;animation:oxBlink 1.4s infinite}
@keyframes oxBlink{50%{opacity:.35}}
/* pack opening */
.ox-pack{display:flex;gap:calc(var(--u)*1.6);justify-content:center;flex-wrap:wrap;perspective:1200px}
.ox-pc{width:calc(var(--u)*19);height:calc(var(--u)*27);position:relative;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.2,.8,.2,1);cursor:pointer}
.ox-pc.open{transform:rotateY(180deg)}
.ox-pc>div{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:flex;flex-direction:column;justify-content:flex-end;padding:calc(var(--u)*1.4);clip-path:polygon(0 0,calc(100% - var(--u)*1.6) 0,100% calc(var(--u)*1.6),100% 100%,0 100%)}
.ox-pc .bk{background:repeating-linear-gradient(135deg,#1a1e2a 0 12px,#141822 12px 24px);border:2px solid var(--acc);display:grid;place-items:center}
.ox-pc .bk .ox-logo{font-size:calc(var(--u)*3)}
.ox-pc .fr{transform:rotateY(180deg);background:linear-gradient(160deg,var(--cc,#2b3346),#0d0f15 70%);gap:calc(var(--u)*.6)}
.ox-pc .fr h3{font-size:calc(var(--u)*2.2)}
.ox-pc .fr .big{font:italic 900 calc(var(--u)*5)/1 'Saira'}
.ox-pc.rare .fr{box-shadow:inset 0 0 0 3px var(--gold)}
/* results */
.ox-res{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:calc(var(--u)*1.6);flex:1;min-height:0}
.ox-tr{display:grid;grid-template-columns:calc(var(--u)*4) 1fr auto;gap:calc(var(--u)*1);align-items:center;padding:calc(var(--u)*.7) calc(var(--u)*1.2);background:rgba(255,255,255,.04);font:700 calc(var(--u)*1.35)/1 'Archivo'}
.ox-tr.me{background:rgba(255,59,31,.25)}
.ox-tr .p{font:italic 900 calc(var(--u)*2)/1 'Saira'}
.ox-bigplace{font:italic 900 calc(var(--u)*12)/0.85 'Saira'}
.ox-bigplace small{font-size:.3em;color:var(--dim)}
/* HUD */
.ox-hud{position:absolute;pointer-events:none;overflow:hidden;font-family:'Saira',sans-serif;--h:1}
.ox-hud .tl{position:absolute;left:calc(var(--u)*2.4*var(--h));top:calc(var(--u)*2*var(--h));display:flex;gap:calc(var(--u)*2*var(--h));align-items:flex-start}
.ox-hud .pos{font:italic 900 calc(var(--u)*7*var(--h))/.8 'Saira';text-shadow:0 2px 12px rgba(0,0,0,.6)}
.ox-hud .pos small{font-size:.38em;color:#c9d3e2}
.ox-hud .lap,.ox-hud .tm{font:italic 800 calc(var(--u)*1.9*var(--h))/1.15 'Saira';text-shadow:0 1px 8px rgba(0,0,0,.6);text-transform:uppercase}
.ox-hud .tm{font-variant-numeric:tabular-nums}
.ox-hud .tr{position:absolute;right:calc(var(--u)*2.4*var(--h));top:calc(var(--u)*2*var(--h));text-align:right;font:italic 800 calc(var(--u)*2*var(--h))/1.2 'Saira';text-transform:uppercase;text-shadow:0 1px 8px rgba(0,0,0,.6)}
.ox-hud .tr .big{font-size:calc(var(--u)*4.4*var(--h));font-variant-numeric:tabular-nums}
.ox-hud .meter{width:calc(var(--u)*22*var(--h));height:calc(var(--u)*.9*var(--h));background:rgba(255,255,255,.18);margin-left:auto;transform:skewX(-20deg)}
.ox-hud .meter i{display:block;height:100%;background:var(--bad)}
.ox-hud .br{position:absolute;right:calc(var(--u)*2.6*var(--h));bottom:calc(var(--u)*2.2*var(--h));display:flex;flex-direction:column;align-items:flex-end;gap:calc(var(--u)*.6*var(--h))}
.ox-hud .spd{font:italic 900 calc(var(--u)*7.6*var(--h))/.8 'Saira';font-variant-numeric:tabular-nums;text-shadow:0 2px 14px rgba(0,0,0,.6)}
.ox-hud .spd small{font-size:.24em;letter-spacing:.12em;margin-left:calc(var(--u)*.5)}
.ox-hud .nitro{position:relative;width:calc(var(--u)*30*var(--h));height:calc(var(--u)*1.7*var(--h));display:flex;gap:calc(var(--u)*.3*var(--h));transform:skewX(-22deg)}
.ox-hud .nitro i{flex:1;background:rgba(255,255,255,.14)}
.ox-hud .nitro i.on{background:var(--nc,#2a7bff);box-shadow:0 0 calc(var(--u)*1) var(--nc,#2a7bff)}
.ox-hud .nitro .win{position:absolute;top:calc(var(--u)*-.5*var(--h));bottom:calc(var(--u)*-.5*var(--h));border:2px solid #ffd23a;background:rgba(255,210,58,.18)}
.ox-hud .nlab{font:italic 900 calc(var(--u)*1.5*var(--h))/1 'Saira';text-transform:uppercase;letter-spacing:.14em;color:var(--nc,#9fd2ff);min-height:1em}
.ox-hud .gear{font:italic 800 calc(var(--u)*1.4*var(--h))/1 'Saira';color:#c9d3e2}
.ox-hud .mm{position:absolute;left:calc(var(--u)*2.4*var(--h));bottom:calc(var(--u)*2.2*var(--h));width:calc(var(--u)*20*var(--h));height:calc(var(--u)*20*var(--h));background:rgba(8,10,16,.5);border-radius:50%;border:1px solid rgba(255,255,255,.12)}
.ox-hud .notes{position:absolute;left:50%;top:22%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:calc(var(--u)*.5*var(--h))}
.ox-hud .note{font:italic 900 calc(var(--u)*2.8*var(--h))/1 'Saira';text-transform:uppercase;letter-spacing:.02em;text-shadow:0 2px 14px rgba(0,0,0,.7);animation:oxNote 1.6s forwards;white-space:nowrap}
.ox-hud .note small{display:block;text-align:center;font-size:.48em;color:#fff;opacity:.9}
@keyframes oxNote{0%{opacity:0;transform:scale(1.6)}10%{opacity:1;transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:translateY(-20px)}}
.ox-hud .center{position:absolute;inset:0;display:grid;place-items:center;font:italic 900 calc(var(--u)*16*var(--h))/1 'Saira';text-shadow:0 4px 30px rgba(0,0,0,.6);pointer-events:none}
.ox-hud .center.pop{animation:oxCount .9s forwards}
@keyframes oxCount{0%{opacity:0;transform:scale(2.2)}20%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:scale(.9)}}
.ox-hud .warn{position:absolute;left:50%;top:40%;transform:translateX(-50%);padding:calc(var(--u)*1) calc(var(--u)*2.4);background:rgba(255,40,30,.85);font:italic 900 calc(var(--u)*2.6*var(--h))/1 'Saira';text-transform:uppercase;clip-path:polygon(calc(var(--u)*1.2) 0,100% 0,calc(100% - var(--u)*1.2) 100%,0 100%)}
.ox-hud .tag{position:absolute;transform:translate(-50%,-100%);font:italic 800 calc(var(--u)*1.25*var(--h))/1 'Saira';text-transform:uppercase;white-space:nowrap;text-shadow:0 1px 6px #000;color:#fff}
.ox-hud .tag i{font-style:normal;color:var(--gold);margin-right:calc(var(--u)*.5)}
.ox-hud .netmsg{position:absolute;left:50%;top:calc(var(--u)*9*var(--h));transform:translateX(-50%);max-width:80%;padding:calc(var(--u)*.7) calc(var(--u)*1.6);border-radius:calc(var(--u)*1);background:rgba(8,10,16,.82);border:1px solid rgba(255,59,31,.55);font:700 calc(var(--u)*1.35*var(--h))/1.3 Archivo,sans-serif;color:#fff;text-align:center}
.ox-hud .fin{position:absolute;left:0;right:0;top:34%;text-align:center;font:italic 900 calc(var(--u)*9*var(--h))/1 'Saira';text-transform:uppercase;text-shadow:0 4px 30px rgba(0,0,0,.6);animation:oxCount 3s forwards}
.ox-hud .who{position:absolute;left:calc(var(--u)*2.4*var(--h));top:calc(var(--u)*10*var(--h));font:italic 800 calc(var(--u)*1.4*var(--h))/1 'Saira';color:var(--pc,#fff);text-transform:uppercase}
.ox-hud .fps{position:absolute;right:calc(var(--u)*1);bottom:calc(var(--u)*.6);font:600 calc(var(--u)*1.1)/1 'Archivo';color:#9fd2ff}
/* touch */
.ox-touch{position:absolute;inset:0;pointer-events:none;z-index:5;display:none}
.ox.touch .ox-touch.on{display:block}
.ox-touch button{position:absolute;pointer-events:auto;border:2px solid rgba(255,255,255,.35);background:rgba(10,12,18,.35);color:#fff;font:italic 900 calc(var(--u)*1.8)/1 'Saira';text-transform:uppercase;border-radius:50%;touch-action:none}
.ox-touch .l,.ox-touch .r{bottom:calc(var(--u)*4);width:calc(var(--u)*13);height:calc(var(--u)*13)}
.ox-touch .l{left:calc(var(--u)*3)}.ox-touch .r{left:calc(var(--u)*18)}
.ox-touch .n{right:calc(var(--u)*3);bottom:calc(var(--u)*4);width:calc(var(--u)*15);height:calc(var(--u)*15);border-color:#2a7bff}
.ox-touch .d{right:calc(var(--u)*20);bottom:calc(var(--u)*3);width:calc(var(--u)*11);height:calc(var(--u)*11)}
.ox-touch .p{right:calc(var(--u)*2);top:calc(var(--u)*2);width:calc(var(--u)*6);height:calc(var(--u)*6);font-size:calc(var(--u)*1.4)}
.ox-touch button.on{background:rgba(255,59,31,.5)}
`;
