// Wabbelball for Spielwerk: mount(root, ctx) starts the game inside `root`, unmount() removes
// everything again (styles, listeners, timers, sounds, connections, elements).
// ctx (from the portal): isActive() – the game frame has the focus; activate(); onStart(); intent.
import { CSS } from './ui/style.js';
import { useTheme } from '../../shared/ui/theme.js';
import { App } from './game/app.js';

let styleRefs = 0;
let styleEl = null;

export function mount(root, ctx = {}) {
  const c = {
    isActive: typeof ctx.isActive === 'function' ? ctx.isActive : () => true,
    activate: typeof ctx.activate === 'function' ? ctx.activate : () => {},
    onStart: typeof ctx.onStart === 'function' ? ctx.onStart : () => {},
    intent: ctx.intent || null,
  };
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.dataset.game = 'wabbelball';
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }
  styleRefs++;
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ffd23a', accentInk: '#2a1d00' });
  let app = null;
  try {
    app = new App(root, c);
    if (ctx.debug) globalThis.__wbApp = app; // only the local test page asks for this
  } catch (err) {
    console.error(err);
    const box = document.createElement('div');
    box.className = 'wb-root';
    box.innerHTML = '<div class="wb-screen wb-solid" style="justify-content:center;text-align:center"><h2 class="wb-h">Wabbelball konnte nicht starten.</h2><p>Lade die Seite neu und versuch es nochmal.</p></div>';
    root.appendChild(box);
    return { unmount() { box.remove(); theme.release(); release(); } };
  }
  return {
    unmount() {
      try { app.destroy(); } catch (e) { console.warn(e); }
      if (globalThis.__wbApp === app) delete globalThis.__wbApp;
      theme.release();
      release();
    },
  };
}

function release() {
  styleRefs = Math.max(0, styleRefs - 1);
  if (!styleRefs && styleEl) { styleEl.remove(); styleEl = null; }
}
