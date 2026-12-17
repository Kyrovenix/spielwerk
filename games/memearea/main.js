// Meme Area for Spielwerk: mount(root, ctx) starts the game inside `root`, unmount() removes
// everything again (styles, listeners, timers, sounds, the online room, elements).
// ctx (from the portal): isActive(), activate(), onStart(), intent ('join:<code>' from an invite link).
import { CSS } from './ui/style.js';
import { useTheme } from '../../shared/ui/theme.js';
import { App } from './app.js';

let styleRefs = 0;
let styleEl = null;

export function mount(root, ctx = {}) {
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.dataset.game = 'memearea';
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }
  styleRefs++;
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#c6ff3a', accentInk: '#132000' });
  let app = null;
  try {
    app = new App(root, {
      isActive: typeof ctx.isActive === 'function' ? ctx.isActive : () => true,
      activate: typeof ctx.activate === 'function' ? ctx.activate : () => {},
      onStart: typeof ctx.onStart === 'function' ? ctx.onStart : () => {},
      intent: typeof ctx.intent === 'string' ? ctx.intent : null,
    });
    if (ctx.debug) globalThis.__maApp = app;
  } catch (err) {
    console.error(err);
    const box = document.createElement('div');
    box.className = 'ma-root';
    box.innerHTML = '<div class="ma-screen" style="justify-content:center;align-items:center;text-align:center"><h2>Meme Area konnte nicht starten.</h2><p>Lade die Seite neu und versuch es nochmal.</p></div>';
    root.appendChild(box);
    return { unmount() { box.remove(); theme.release(); release(); } };
  }
  return {
    unmount() {
      try { app.destroy(); } catch (e) { console.warn(e); }
      if (globalThis.__maApp === app) delete globalThis.__maApp;
      theme.release();
      release();
    },
  };
}

function release() {
  styleRefs = Math.max(0, styleRefs - 1);
  if (!styleRefs && styleEl) { styleEl.remove(); styleEl = null; }
}
