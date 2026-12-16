// Text layers of a meme. Positions and sizes are normalized to the template, so a meme looks the
// same on every screen: x, y = centre of the text box (0..1 of width and height), w = width of the
// box (share of the template width), s = font size (share of the template width).
// On the network a layer carries the text with its final line breaks (`tx`), so every device draws
// exactly the same lines, whatever its font metrics.

// Fonts (Google Fonts, SIL Open Font License; loaded only while Meme Area runs, see render/fonts.js)
export const FONTS = [
  { id: 'anton', name: 'Anton', css: 'Anton', classic: true },
  { id: 'oswald', name: 'Oswald', css: 'Oswald' },
  { id: 'archivo', name: 'Archivo Black', css: 'Archivo Black' },
  { id: 'bangers', name: 'Bangers', css: 'Bangers' },
  { id: 'comic', name: 'Comic Neue', css: 'Comic Neue' },
  { id: 'marker', name: 'Permanent Marker', css: 'Permanent Marker' },
  { id: 'caveat', name: 'Caveat', css: 'Caveat' },
  { id: 'roboto', name: 'Roboto', css: 'Roboto' },
  { id: 'serif', name: 'Playfair Display', css: 'Playfair Display' },
  { id: 'lobster', name: 'Lobster', css: 'Lobster' },
  { id: 'pixel', name: 'Press Start 2P', css: 'Press Start 2P' },
  { id: 'mono', name: 'Space Mono', css: 'Space Mono' },
];
export const FONT_IDS = FONTS.map((f) => f.id);
export const fontOf = (id) => FONTS.find((f) => f.id === id) || FONTS[0];

export const SWATCHES = ['#ffffff', '#000000', '#ffd23a', '#ff3d7f', '#c6ff3a', '#3ae0ff', '#ff7a1a', '#9b5cff', '#ff2e2e', '#2ee66b', '#1e3a8a', '#7a4a2a'];

export const MAX_LAYERS = 12;
export const MAX_TEXT = 300;

const clamp = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const color = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const round = (v, p = 4) => Math.round(v * 10 ** p) / 10 ** p;

export function newLayer(over = {}) {
  return cleanLayer({
    tx: '', x: 0.5, y: 0.5, w: 0.8, s: 0.08, r: 0, f: 'anton', c: '#ffffff', sc: '#000000', sw: 0.16, sh: 0, a: 'c', o: 1, b: false, i: false, u: true,
    ...over,
  });
}

// Classic meme text: white Impact-like letters with a black outline, top and bottom
export function classicLayers() {
  return [
    newLayer({ y: 0.11, w: 0.94, s: 0.095, id: 'top', fit: true }),
    newLayer({ y: 0.89, w: 0.94, s: 0.095, id: 'bottom', fit: true }),
  ];
}

// one layer, checked and clamped (from the editor, the draft or the network)
export function cleanLayer(l) {
  const o = l && typeof l === 'object' ? l : {};
  const tx = String(o.tx ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, MAX_TEXT);
  return {
    id: typeof o.id === 'string' && /^[a-z0-9_-]{1,16}$/i.test(o.id) ? o.id : undefined,
    tx,
    x: round(clamp(o.x, -0.2, 1.2, 0.5)),
    y: round(clamp(o.y, -0.2, 1.2, 0.5)),
    w: round(clamp(o.w, 0.05, 1.5, 0.8)),
    s: round(clamp(o.s, 0.012, 0.4, 0.08)),
    r: round(clamp(o.r, -180, 180, 0), 2),
    f: FONT_IDS.includes(o.f) ? o.f : 'anton',
    c: color(o.c, '#ffffff'),
    sc: color(o.sc, '#000000'),
    sw: round(clamp(o.sw, 0, 0.3, 0.16), 3),
    sh: round(clamp(o.sh, 0, 1, 0), 2),
    a: o.a === 'l' || o.a === 'r' ? o.a : 'c',
    o: round(clamp(o.o, 0.1, 1, 1), 2),
    b: o.b === true,
    i: o.i === true,
    u: o.u === true,
    fit: o.fit === true,
  };
}

export function cleanLayers(list) {
  return (Array.isArray(list) ? list : Object.values(list || {})).slice(0, MAX_LAYERS).map(cleanLayer);
}

// The layer as it goes over the network (rules: firebase/database.rules.json, ma/$code/sub).
// lay: the author's layout { lines, s } (render/meme.js), so wrapped lines and a fitted size travel
// as they were drawn.
export function layerToWire(l, lay) {
  const c = cleanLayer(l);
  const s = lay && Number.isFinite(lay.s) ? Math.max(0.012, Math.min(0.4, Math.round(lay.s * 1e4) / 1e4)) : c.s;
  return {
    tx: (lay?.lines ? lay.lines.join('\n') : c.tx).slice(0, MAX_TEXT),
    x: c.x, y: c.y, w: c.w, s, r: c.r, f: c.f, c: c.c, sc: c.sc, sw: c.sw, sh: c.sh, a: c.a, o: c.o, b: c.b, i: c.i, u: c.u,
  };
}

// a layer with nothing to draw
export const emptyLayer = (l) => !String(l?.tx || '').trim();
