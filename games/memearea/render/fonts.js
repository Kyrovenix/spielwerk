// The fonts of the editor (Google Fonts, SIL Open Font License). They load only when Meme Area is
// opened (the site's security policy allows fonts.googleapis.com and fonts.gstatic.com).
// The canvas can only draw a font that is loaded, so drawing waits for the fonts it needs.
import { FONTS, fontOf } from '../core/layers.js';

const CSS_URL = 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bangers'
  + '&family=Caveat:wght@400;700&family=Comic+Neue:ital,wght@0,400;0,700;1,400;1,700&family=Lobster'
  + '&family=Oswald:wght@400;700&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,400;0,700;1,400;1,700'
  + '&family=Press+Start+2P&family=Roboto:ital,wght@0,400;0,700;1,400;1,700&family=Space+Mono:ital,wght@0,400;0,700;1,400;1,700&display=swap';

let linkEl = null;
const loaded = new Set();

export function addFontCss() {
  if (linkEl || typeof document === 'undefined') return;
  linkEl = document.querySelector('link[data-ma-fonts]');
  if (linkEl) return;
  linkEl = document.createElement('link');
  linkEl.rel = 'stylesheet';
  linkEl.href = CSS_URL;
  linkEl.dataset.maFonts = '1';
  document.head.appendChild(linkEl);
}

export const fontKey = (f, b, i) => `${i ? 'italic ' : ''}${b ? 700 : 400} 40px "${fontOf(f).css}"`;

// waits (at most `timeout` ms) until the fonts of these layers can be drawn
export async function ensureFonts(layers, timeout = 2500) {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  addFontCss();
  const want = [...new Set((layers || []).map((l) => fontKey(l.f, l.b, l.i)))].filter((k) => !loaded.has(k));
  if (!want.length) return;
  await Promise.race([
    Promise.all(want.map((k) => document.fonts.load(k).then(() => loaded.add(k)).catch(() => {}))),
    new Promise((r) => setTimeout(r, timeout)),
  ]);
}

export function preloadAllFonts() {
  ensureFonts(FONTS.map((f) => ({ f: f.id, b: false, i: false })), 6000).catch(() => {});
}
