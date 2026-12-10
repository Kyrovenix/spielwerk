// Markup and styles of Höhenrausch (the climb with Murmeli), scoped under .mm.
export const css = `
.mm { position: absolute; inset: 0; overflow: hidden; container: mm / size; isolation: isolate; background: #9cc6ea; color: #fff;
  --mm-ink: #fff; --mm-dim: #c9d6e6; --mm-glass: rgba(14, 22, 38, 0.74); --mm-line: rgba(255,255,255,0.14);
  --mm-accent: #ffb627; --mm-accent-2: #ffc95a; --mm-accent-ink: #2a1a00; --mm-good: #3fd18b; --mm-bad: #ff5a4a; --mm-gem: #5ad8ff;
  --mm-display: 'Barlow Condensed', 'Arial Narrow', 'Roboto Condensed', sans-serif; --mm-body: 'Archivo', 'Segoe UI', system-ui, sans-serif;
  font-family: var(--mm-body); font-size: 15px; line-height: 1.4; text-align: left; user-select: none; -webkit-user-select: none; }
.mm [hidden] { display: none !important; }
.mm canvas.mm-gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.mm button { font: inherit; color: inherit; }
.mm kbd { display: inline-block; min-width: 1.5em; padding: 0 5px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.3); border-bottom-width: 2px; font: 700 12px/1.6 var(--mm-body); text-align: center; color: #fff; background: rgba(255,255,255,0.08); }
.mm .mm-layer { position: absolute; inset: 0; display: flex; padding: max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(16px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px)); overflow-y: auto; }
.mm .mm-layer.dim { background: rgba(8, 14, 26, 0.5); }
.mm .mm-card { background: var(--mm-glass); border: 1px solid var(--mm-line); border-radius: 16px; padding: 22px; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 24px 60px rgba(0,0,0,0.3); }
.mm .mm-btn { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; border: 1px solid var(--mm-line); border-radius: 12px; padding: 12px 15px; background: rgba(255,255,255,0.07); cursor: pointer; font-weight: 650; font-size: 15px; text-align: left; transition: background-color .12s; }
.mm .mm-btn:hover { background: rgba(255,255,255,0.14); }
.mm .mm-btn:focus-visible, .mm input:focus-visible, .mm .mm-seg button:focus-visible, .mm .mm-lv:focus-visible { outline: 3px solid var(--mm-accent); outline-offset: 2px; }
.mm .mm-btn.primary { background: var(--mm-accent); border-color: transparent; color: var(--mm-accent-ink); }
.mm .mm-btn.primary:hover { background: var(--mm-accent-2); }
.mm .mm-btn.primary .lbl { font: 800 25px/1 var(--mm-display); text-transform: uppercase; letter-spacing: 0.03em; }
.mm .mm-btn small { opacity: 0.8; font-weight: 600; font-size: 13px; }
.mm .mm-btn.warn { border-color: rgba(255,120,100,0.6); background: rgba(255,90,74,0.18); }
.mm .mm-btn.ghost { background: transparent; border-color: transparent; width: auto; padding: 8px 10px; }
.mm .mm-row { display: flex; gap: 8px; flex-wrap: wrap; }
.mm .mm-row > .mm-btn { flex: 1 1 140px; }
.mm .mm-eyebrow { font: 700 11px/1 var(--mm-body); letter-spacing: 0.16em; text-transform: uppercase; color: var(--mm-dim); }
.mm .mm-hint { color: var(--mm-dim); font-size: 13px; margin: 0; line-height: 1.5; }

/* title */
.mm #mm-title { align-items: flex-end; }
.mm .mm-title-card { width: min(540px, 100%); display: grid; grid-template-columns: minmax(0, 1fr); gap: 13px; margin-top: auto; }
.mm .mm-logo { font: 800 min(76px, 7cqw)/0.84 var(--mm-display); text-transform: uppercase; letter-spacing: 0.01em; white-space: nowrap; }
@container mm (max-width: 720px) { .mm .mm-logo { font-size: min(64px, 11cqw); } }
.mm .mm-logo span { color: var(--mm-accent); }
.mm .mm-sub { margin: 0; color: #e3ebf5; max-width: 48ch; }
.mm .mm-recs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.mm .mm-recs div { display: grid; gap: 2px; padding: 9px 11px; border-radius: 11px; background: rgba(255,255,255,0.07); border: 1px solid var(--mm-line); }
.mm .mm-recs strong { font: 800 23px/1 var(--mm-display); font-variant-numeric: tabular-nums; }
.mm .mm-recs span { font-size: 11px; color: var(--mm-dim); font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.mm .mm-desc { margin: 0; font-size: 13px; color: var(--mm-dim); }
.mm .mm-keys { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 13px; color: var(--mm-dim); margin: 0; align-items: center; }

/* hud */
.mm #mm-hud { position: absolute; inset: 0; pointer-events: none; text-shadow: 0 1px 6px rgba(0,0,0,0.45); }
.mm .mm-tl { position: absolute; left: max(16px, env(safe-area-inset-left, 0px)); top: max(12px, env(safe-area-inset-top, 0px)); display: grid; gap: 6px; }
.mm .mm-count { display: flex; align-items: center; gap: 8px; font: 800 26px/1 var(--mm-display); font-variant-numeric: tabular-nums; }
.mm .mm-count svg { width: 18px; height: 24px; }
.mm .mm-count small { font: 700 16px/1 var(--mm-display); color: var(--mm-dim); }
.mm .mm-edels { display: flex; gap: 5px; }
.mm .mm-edels svg { width: 22px; height: 22px; opacity: 0.3; }
.mm .mm-edels svg.on { opacity: 1; }
.mm .mm-top { position: absolute; left: 50%; top: max(8px, env(safe-area-inset-top, 0px)); transform: translateX(-50%); text-align: center; display: grid; justify-items: center; gap: 2px; }
.mm .mm-height { font: 800 46px/0.95 var(--mm-display); font-variant-numeric: tabular-nums; letter-spacing: .01em; }
.mm .mm-height small { font-size: 0.55em; margin-left: 2px; color: var(--mm-dim); }
.mm .mm-sub2 { display: flex; gap: 10px; font: 700 13px var(--mm-body); font-variant-numeric: tabular-nums; color: #eef3fa; }
.mm .mm-sub2 span:first-child { color: var(--mm-accent-2); }
.mm .mm-lvname { font: 700 11px var(--mm-body); letter-spacing: .16em; text-transform: uppercase; color: #eef3fa; opacity: .85; }
.mm .mm-meter { position: absolute; right: max(18px, env(safe-area-inset-right, 0px)); top: 50%; transform: translateY(-50%); height: min(46%, 320px); width: 8px; border-radius: 4px; background: rgba(14,22,38,0.35); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.25); }
.mm .mm-meter i { position: absolute; left: 0; right: 0; border-top: 1px solid rgba(255,255,255,0.5); }
.mm .mm-meter b { position: absolute; left: 50%; width: 18px; height: 18px; margin: 0 0 -9px -9px; border-radius: 50%; background: var(--mm-accent); border: 2px solid #fff; box-shadow: 0 1px 6px rgba(0,0,0,.4); }
.mm .mm-meter u { position: absolute; left: -6px; right: -6px; height: 3px; margin-bottom: -1px; background: #fff; border-radius: 2px; opacity: .85; text-decoration: none; }
.mm .mm-meter em { position: absolute; right: 16px; font: 700 11px var(--mm-body); font-style: normal; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; color: #eef3fa; transform: translateY(50%); opacity: .8; }
.mm .mm-tr { position: absolute; right: max(16px, env(safe-area-inset-right, 0px)); top: max(12px, env(safe-area-inset-top, 0px)); text-align: right; display: grid; gap: 4px; justify-items: end; }
.mm .mm-fps { font: 600 12px var(--mm-body); color: #eef3fa; }
.mm .mm-hintbox { position: absolute; left: 50%; bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 8px); transform: translateX(-50%); max-width: min(620px, calc(100% - 32px)); padding: 9px 14px; border-radius: 12px; background: rgba(14,22,38,0.7); border: 1px solid var(--mm-line); font-size: 14px; text-align: center; text-shadow: none; opacity: 0; transition: opacity .25s; }
.mm .mm-hintbox.show { opacity: 1; }
.mm .mm-banner { position: absolute; left: 50%; top: 22%; transform: translateX(-50%); text-align: center; opacity: 0; transition: opacity .25s, transform .25s; display: grid; gap: 4px; justify-items: center; }
.mm .mm-banner.show { opacity: 1; }
.mm .mm-banner strong { font: 800 clamp(36px, 7cqw, 64px)/0.9 var(--mm-display); text-transform: uppercase; letter-spacing: 0.03em; }
.mm .mm-banner span { font: 600 15px var(--mm-body); }
.mm .mm-fade { position: absolute; inset: 0; background: #0b1424; opacity: 0; pointer-events: none; transition: opacity .18s; }
.mm .mm-fade.on { opacity: 0.85; }
.mm .mm-drop { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%) scale(.9); font: 800 clamp(30px, 6cqw, 52px)/1 var(--mm-display); text-transform: uppercase; color: #ffd0c8; opacity: 0; transition: opacity .2s, transform .2s; text-align: center; }
.mm .mm-drop.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.mm .mm-drop span { display: block; font: 600 14px var(--mm-body); text-transform: none; color: #fff; margin-top: 6px; }
.mm .mm-note { position: absolute; left: 50%; top: calc(max(12px, env(safe-area-inset-top, 0px)) + 96px); transform: translateX(-50%); width: min(520px, calc(100% - 32px)); padding: 9px 14px; border-radius: 10px; background: rgba(14,22,38,0.85); border: 1px solid var(--mm-line); font-size: 13px; text-align: center; text-shadow: none; }

/* pause, settings, finish */
.mm .mm-pause-card { margin: auto; width: min(400px, 100%); display: grid; gap: 10px; }
.mm h2 { margin: 0 0 4px; font: 800 44px/0.9 var(--mm-display); text-transform: uppercase; }
.mm .mm-set-card { margin: auto; width: min(520px, 100%); display: grid; gap: 15px; }
.mm .mm-set { display: grid; gap: 7px; }
.mm .mm-set > label:not(.mm-check), .mm .mm-set .lbl { font-weight: 700; display: flex; justify-content: space-between; gap: 10px; }
.mm .mm-set output { font-variant-numeric: tabular-nums; color: var(--mm-dim); font-weight: 600; }
.mm input[type="range"] { width: 100%; accent-color: var(--mm-accent); }
.mm .mm-check { display: flex; gap: 10px; align-items: center; font-weight: 600; cursor: pointer; }
.mm .mm-check input { width: 18px; height: 18px; accent-color: var(--mm-accent); }
.mm .mm-seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; background: rgba(255,255,255,0.07); border-radius: 10px; }
.mm .mm-seg button { border: 0; border-radius: 7px; padding: 8px 6px; background: transparent; cursor: pointer; font-weight: 650; color: var(--mm-dim); }
.mm .mm-seg button[aria-pressed="true"] { background: #fff; color: #0f1828; }
.mm .mm-done-card { margin: auto; width: min(580px, 100%); display: grid; gap: 15px; }
.mm .mm-big { font: 800 64px/0.9 var(--mm-display); font-variant-numeric: tabular-nums; }
.mm .mm-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 8px; }
.mm .mm-stats div { display: grid; gap: 2px; padding: 10px 12px; border-radius: 10px; background: rgba(255,255,255,0.07); font-variant-numeric: tabular-nums; }
.mm .mm-stats strong { font: 800 26px/1 var(--mm-display); }
.mm .mm-stats span { font-size: 12px; color: var(--mm-dim); font-weight: 600; }
.mm .mm-badge { justify-self: start; padding: 4px 10px; border-radius: 99px; background: var(--mm-accent); color: var(--mm-accent-ink); font-weight: 800; font-size: 13px; }
.mm .mm-lb { display: grid; gap: 2px; font-variant-numeric: tabular-nums; margin-top: 8px; }
.mm .mm-lb div { display: grid; grid-template-columns: 2em minmax(0, 1fr) auto; gap: 10px; padding: 6px 8px; border-radius: 7px; font-size: 14px; }
.mm .mm-lb div:nth-child(odd) { background: rgba(255,255,255,0.05); }
.mm .mm-lb div.me { background: rgba(255,182,39,0.22); font-weight: 750; }
.mm .mm-lb .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mm .mm-name { display: flex; gap: 8px; flex-wrap: wrap; }
.mm .mm-name input { flex: 1 1 180px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--mm-line); background: rgba(255,255,255,0.08); color: #fff; font: 600 15px var(--mm-body); }

/* touch: the left half is a joystick that appears under the thumb and follows it,
   the right half turns the camera (double tap: behind Murmeli), jump and spurt bottom right */
.mm #mm-touch { position: absolute; inset: 0; touch-action: none; -webkit-touch-callout: none; }
.mm .mm-stick { position: absolute; left: 0; top: 64px; bottom: 0; width: 50%; touch-action: none; }
.mm .mm-stick .base { position: absolute; width: 150px; height: 150px; margin: -75px 0 0 -75px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.4); background: radial-gradient(circle, rgba(255,255,255,0.05), rgba(255,255,255,0.14)); }
.mm .mm-stick .knob { position: absolute; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%; background: rgba(255,255,255,0.55); box-shadow: 0 2px 10px rgba(0,0,0,0.25); }
.mm .mm-stick:not(.on) .base { left: calc(max(16px, env(safe-area-inset-left, 0px)) + 110px) !important; top: calc(100% - max(16px, env(safe-area-inset-bottom, 0px)) - 110px) !important; opacity: 0.35; }
.mm .mm-stick:not(.on) .knob { left: calc(max(16px, env(safe-area-inset-left, 0px)) + 110px) !important; top: calc(100% - max(16px, env(safe-area-inset-bottom, 0px)) - 110px) !important; opacity: 0.35; }
.mm .mm-look { position: absolute; right: 0; top: 64px; width: 50%; bottom: 0; touch-action: none; }
.mm .mm-tbtn { position: absolute; border-radius: 50%; border: 2px solid rgba(255,255,255,0.6); background: rgba(14,22,38,0.42); color: #fff; font: 800 16px var(--mm-display); text-transform: uppercase; letter-spacing: .05em; display: grid; place-items: center; touch-action: none; -webkit-tap-highlight-color: transparent; }
.mm .mm-tbtn.on { background: rgba(255,182,39,0.8); color: var(--mm-accent-ink); transform: scale(0.95); }
.mm #mmt-jump { width: 112px; height: 112px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 14px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 22px); font-size: 20px; }
.mm #mmt-dash { width: 78px; height: 78px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 140px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 30px); }
.mm #mmt-cam { width: 56px; height: 56px; right: calc(max(16px, env(safe-area-inset-right, 0px)) + 42px); bottom: calc(max(16px, env(safe-area-inset-bottom, 0px)) + 150px); font-size: 12px; }
.mm #mmt-pause { position: absolute; right: max(16px, env(safe-area-inset-right, 0px)); top: max(12px, env(safe-area-inset-top, 0px)); width: 44px; height: 44px; border-radius: 10px; border: 1px solid var(--mm-line); background: rgba(14,22,38,0.5); display: grid; place-items: center; }
.mm #mmt-pause i { display: inline-block; width: 5px; height: 16px; background: #fff; margin: 0 2px; border-radius: 1px; }
.mm.touch .mm-tr { top: calc(max(12px, env(safe-area-inset-top, 0px)) + 52px); }
.mm.touch .mm-meter { top: 42%; }
.mm.touch .mm-keys { display: none; }
@container mm (max-width: 640px) {
  .mm .mm-height { font-size: 36px; }
  .mm .mm-count { font-size: 21px; }
  .mm .mm-recs strong { font-size: 19px; }
  .mm .mm-title-card { gap: 10px; padding: 16px; }
  .mm .mm-meter em { display: none; }
}
@media (prefers-reduced-motion: reduce) { .mm * { transition: none !important; } }
`;

export const GEM = '<svg viewBox="0 0 18 24" aria-hidden="true"><path d="M9 1l8 11-8 11-8-11z" fill="#5ad8ff" stroke="#fff" stroke-width="1.4"/><path d="M9 1v22M1 12h16" stroke="#bff0ff" stroke-width=".8"/></svg>';
export const EDEL = '<svg viewBox="0 0 22 22" aria-hidden="true"><g fill="#fff" stroke="#c9d6e6" stroke-width=".6">' + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<ellipse cx="11" cy="4.6" rx="2.4" ry="4.4" transform="rotate(${a} 11 11)"/>`).join('') + '</g><circle cx="11" cy="11" r="3" fill="#ffd23f"/></svg>';

export const html = `
<canvas class="mm-gl" id="mm-gl"></canvas>

<section id="mm-hud" hidden>
  <div class="mm-tl">
    <div class="mm-count">${GEM}<span id="mm-gems">0</span><small id="mm-gtot">/ 0</small></div>
    <div class="mm-edels" id="mm-edels">${EDEL.repeat(5)}</div>
  </div>
  <div class="mm-top">
    <div class="mm-height" id="mm-h">0<small>m</small></div>
    <div class="mm-sub2"><span id="mm-best"></span><span id="mm-time">0:00.00</span></div>
    <div class="mm-lvname" id="mm-lvname"></div>
  </div>
  <div class="mm-tr"><span class="mm-fps" id="mm-fps" hidden></span></div>
  <div class="mm-meter" id="mm-meter" aria-hidden="true"></div>
  <div class="mm-banner" id="mm-banner"><strong id="mm-banner-t"></strong><span id="mm-banner-s"></span></div>
  <div class="mm-drop" id="mm-drop"></div>
  <div class="mm-hintbox" id="mm-hint"></div>
  <div class="mm-note" id="mm-note" hidden></div>
</section>
<div class="mm-fade" id="mm-fade"></div>

<section id="mm-touch" hidden>
  <div class="mm-stick" id="mmt-stick"><div class="base"></div><div class="knob"></div></div>
  <div class="mm-look" id="mmt-look"></div>
  <button type="button" class="mm-tbtn" id="mmt-cam" aria-label="Kamera hinter Murmeli">Kam</button>
  <button type="button" class="mm-tbtn" id="mmt-dash">Spurt</button>
  <button type="button" class="mm-tbtn" id="mmt-jump">Sprung</button>
  <button type="button" id="mmt-pause" aria-label="Pause"><span><i></i><i></i></span></button>
</section>

<section id="mm-title" class="mm-layer">
  <div class="mm-card mm-title-card">
    <span class="mm-eyebrow">3D-Kletterspiel · nur nach oben</span>
    <div class="mm-logo">Höhen<span>rausch</span></div>
    <p class="mm-sub">Murmeli will hoch hinaus: über Heuballen, Felsnadeln, Gletscher und Wolken bis zum Gipfelkreuz in 340 m Höhe. Wer danebenspringt, fällt, manchmal ganz nach unten.</p>
    <div class="mm-recs" id="mm-recs"></div>
    <div class="mm-set"><span class="lbl">Modus</span>
      <div class="mm-seg" id="mm-mode" role="group" aria-label="Modus"><button type="button" data-v="hard">Klassisch</button><button type="button" data-v="easy">Mit Rastplätzen</button></div>
      <p class="mm-desc" id="mm-mode-desc"></p>
    </div>
    <button class="mm-btn primary" id="mm-start" type="button"><span class="lbl" id="mm-start-l">Los geht's</span><small id="mm-start-sub">Enter</small></button>
    <div class="mm-row">
      <button class="mm-btn" id="mm-new" type="button" hidden><span id="mm-new-l">Neuer Aufstieg</span></button>
      <button class="mm-btn" id="mm-open-set" type="button"><span>Einstellungen</span><span aria-hidden="true">→</span></button>
    </div>
    <button class="mm-btn" id="mm-lib" type="button"><span>Zur Spielebibliothek</span><span aria-hidden="true">←</span></button>
    <p class="mm-keys" id="mm-keys"></p>
  </div>
</section>

<section id="mm-pause" class="mm-layer dim" hidden>
  <div class="mm-card mm-pause-card">
    <h2>Pause</h2>
    <p class="mm-hint" id="mm-p-info"></p>
    <button class="mm-btn primary" id="mm-resume" type="button"><span class="lbl">Weiter</span><small id="mm-resume-sub">Esc</small></button>
    <button class="mm-btn" id="mm-p-cp" type="button"><span>Zum letzten Rastplatz</span><small>R</small></button>
    <button class="mm-btn" id="mm-p-set" type="button"><span>Einstellungen</span></button>
    <button class="mm-btn" id="mm-p-restart" type="button"><span id="mm-p-restart-l">Neuer Aufstieg</span></button>
    <button class="mm-btn" id="mm-p-title" type="button"><span>Zum Titel (Stand wird gespeichert)</span></button>
  </div>
</section>

<section id="mm-settings" class="mm-layer dim" hidden>
  <div class="mm-card mm-set-card">
    <div class="mm-row" style="justify-content:space-between;align-items:center"><h2>Einstellungen</h2><button class="mm-btn ghost" id="mm-set-close" type="button">Fertig</button></div>
    <div class="mm-set"><label for="mm-sens">Kamera-Empfindlichkeit <output id="mm-sens-o"></output></label><input type="range" id="mm-sens" min="0.2" max="3" step="0.05"></div>
    <div class="mm-set">
      <label class="mm-check"><input type="checkbox" id="mm-inv"> Kamera vertikal umkehren</label>
      <label class="mm-check"><input type="checkbox" id="mm-follow"> Kamera schwenkt beim Laufen mit (Controller und Touch)</label>
      <label class="mm-check"><input type="checkbox" id="mm-showfps"> Bilder pro Sekunde anzeigen</label>
    </div>
    <div class="mm-set"><label for="mm-vol">Lautstärke <output id="mm-vol-o"></output></label><input type="range" id="mm-vol" min="0" max="1" step="0.05"></div>
    <div class="mm-set"><label for="mm-mus">Musik <output id="mm-mus-o"></output></label><input type="range" id="mm-mus" min="0" max="1" step="0.05"></div>
    <div class="mm-set"><span class="lbl">Grafik</span>
      <div class="mm-seg" id="mm-q" role="group" aria-label="Grafikstufe"><button type="button" data-v="low">Niedrig</button><button type="button" data-v="medium">Mittel</button><button type="button" data-v="high">Hoch</button></div>
      <p class="mm-hint" id="mm-q-desc"></p>
    </div>
    <p class="mm-hint" id="mm-pad-status"></p>
  </div>
</section>

<section id="mm-done" class="mm-layer dim" hidden>
  <div class="mm-card mm-done-card" id="mm-done-card"></div>
</section>
`;
