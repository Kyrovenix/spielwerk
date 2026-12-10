// Reference solutions: one tested design per level. The tests run each of them through the
// simulation (every level must be solvable within its budget), and the title screen shows one
// of them. Built with a few helpers for trusses, arches, cables and movable leaves.
import { Builder, Design } from './model.js';
import { MATERIALS } from './materials.js';

const P = (x, y) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
const lerp = (a, b, t) => a + (b - a) * t;

// n equal road segments from (x0, y0) to (x1, y1); returns beams and the nodes
function road(x0, y0, x1, y1, n, mat = 'road') {
  const pts = [], beams = [];
  for (let i = 0; i <= n; i++) pts.push(P(lerp(x0, x1, i / n), lerp(y0, y1, i / n)));
  for (let i = 0; i < n; i++) beams.push([pts[i], pts[i + 1], mat]);
  return { pts, beams };
}
// Warren truss on a list of deck nodes: top nodes above the middle of each panel
function warren(deck, h, chord, web, opts = {}) {
  const out = [];
  const top = [];
  for (let i = 0; i < deck.length - 1; i++) {
    const a = deck[i], b = deck[i + 1];
    const hh = typeof h === 'function' ? h((a[0] + b[0]) / 2) : h;
    top.push(P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + hh));
  }
  for (let i = 0; i < top.length; i++) {
    out.push([deck[i], top[i], opts.endWeb && (i === 0 || i === top.length - 1) ? opts.endWeb : web], [top[i], deck[i + 1], opts.endWeb && (i === 0 || i === top.length - 1) ? opts.endWeb : web]);
    if (i < top.length - 1) out.push([top[i], top[i + 1], chord]);
  }
  return { beams: out, top };
}
// Pratt truss: verticals over the inner deck nodes, diagonals falling to the middle
function pratt(deck, h, chord, web, diag = web) {
  const out = [], n = deck.length - 1, top = [];
  for (let i = 1; i < n; i++) top.push(P(deck[i][0], deck[i][1] + (typeof h === 'function' ? h(deck[i][0]) : h)));
  out.push([deck[0], top[0], chord], [deck[n], top[top.length - 1], chord]);
  for (let i = 0; i < top.length - 1; i++) out.push([top[i], top[i + 1], chord]);
  for (let i = 1; i < n; i++) out.push([deck[i], top[i - 1], web]);
  const mid = n / 2;
  for (let i = 1; i < n - 1; i++) {
    if (i < mid) out.push([top[i - 1], deck[i + 1], diag]);
    else out.push([deck[i], top[i], diag]);
  }
  return { beams: out, top };
}
// struts from an anchor to deck nodes
const fan = (anchor, nodes, mat) => nodes.map((n) => [anchor, n, mat]);
// a long strut held at its middle by a brace to `to`: half the buckling length
const braced = (a, b, mat, to) => { const m = P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return [[a, m, mat], [m, b, mat], [m, to, mat]]; };
// parabolic arch from a to b with rise f, n segments, posts to the deck at y = deckY
function arch(a, b, f, n, mat, deckY, post, opts = {}) {
  const pts = [], beams = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(P(lerp(a[0], b[0], t), lerp(a[1], b[1], t) + 4 * f * t * (1 - t)));
  }
  for (let i = 0; i < n; i++) beams.push([pts[i], pts[i + 1], mat]);
  if (post) for (let i = 1; i < n; i++) if (deckY - pts[i][1] > 0.35) beams.push([pts[i], P(pts[i][0], deckY), post]);
  if (opts.brace) for (let i = 1; i < n - 1; i++) if (deckY - pts[i][1] > 0.35 && deckY - pts[i + 1][1] > 0.35 && Math.hypot(pts[i + 1][0] - pts[i][0], deckY - pts[i][1]) <= MATERIALS[opts.brace].maxLen) beams.push([pts[i], P(pts[i + 1][0], deckY), opts.brace]);
  return { beams, pts };
}

// truss arch: two parabolic chords joined by verticals and diagonals, posts from the upper
// chord to the deck
function trussArch(a, b, f, n, depth, chord, web, deckY, post) {
  const lo = [], up = [], beams = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t) + 4 * f * t * (1 - t);
    lo.push(P(x, y));
    up.push(i === 0 || i === n ? P(x, y) : P(x, Math.min(deckY, y + depth)));
  }
  for (let i = 0; i < n; i++) beams.push([lo[i], lo[i + 1], chord]);
  for (let i = 0; i < n; i++) if (Math.hypot(up[i + 1][0] - up[i][0], up[i + 1][1] - up[i][1]) > 0.3) beams.push([up[i], up[i + 1], chord]);
  for (let i = 1; i < n; i++) {
    if (up[i][1] - lo[i][1] > 0.3) beams.push([lo[i], up[i], web]);
    if (i < n - 1 && up[i + 1][1] - lo[i + 1][1] > 0.3) beams.push([i < n / 2 ? lo[i] : up[i], i < n / 2 ? up[i + 1] : lo[i + 1], web]);
    if (deckY - up[i][1] > 0.35) beams.push([up[i], P(up[i][0], deckY), post]);
  }
  return { beams, lo, up };
}

export function buildDesign(level, sol) {
  const b = new Builder(level, new Design(), { free: true });
  for (const [a, c, mat, hyd] of sol.beams) {
    const r = b.addBeam({ x: a[0], y: a[1] }, { x: c[0], y: c[1] }, mat);
    if (r.error) throw new Error(`${level.id}: ${r.error} (${a} → ${c}, ${mat})`);
    if (hyd) b.setHyd(r.id, hyd);
  }
  for (const [x, y, j] of sol.joints || []) {
    const id = b.nodeAt(x, y, 0.05);
    if (!id) throw new Error(`${level.id}: kein Knoten bei ${x}, ${y}`);
    b.setJoint(id, j);
  }
  return b;
}

// extension of a cylinder from anchor to a leaf node, when the leaf turns up by deg around pivot
function ext(pivot, anchor, node, deg) {
  const a = ((node[0] > pivot[0] ? 1 : -1) * deg * Math.PI) / 180;
  const dx = node[0] - pivot[0], dy = node[1] - pivot[1];
  const nx = pivot[0] + dx * Math.cos(a) - dy * Math.sin(a), ny = pivot[1] + dx * Math.sin(a) + dy * Math.cos(a);
  return Math.round((Math.hypot(nx - anchor[0], ny - anchor[1]) / Math.hypot(node[0] - anchor[0], node[1] - anchor[1])) * 100) / 100;
}
const hyd = (pivot, anchor, node, deg) => [anchor, node, 'hydraulic', { group: 'A', ext: ext(pivot, anchor, node, deg) }];

const merge = (...parts) => ({ beams: parts.flatMap((p) => p.beams || (Array.isArray(p) ? p : [])), joints: parts.flatMap((p) => p.joints || []) });

export const SOLUTIONS = {
  '1-1': () => road(0, 0, 6, 0, 2),
  '1-2': () => { const r = road(0, 0, 12, 0, 4); return merge(r, warren(r.pts, 2.4, 'wood', 'wood')); },
  '1-3': () => { const r = road(0, 0, 14, 0, 4); return merge(r, fan(P(0, -3), [r.pts[1]], 'wood'), fan(P(14, -3), [r.pts[3]], 'wood'), [[P(0, -3), P(3.5, -1.6), 'wood'], [P(3.5, -1.6), r.pts[2], 'wood'], [P(14, -3), P(10.5, -1.6), 'wood'], [P(10.5, -1.6), r.pts[2], 'wood'], [P(3.5, -1.6), r.pts[1], 'wood'], [P(10.5, -1.6), r.pts[3], 'wood']]); },
  '1-4': () => { const r = road(0, 0, 16, 2, 5); return merge(r, warren(r.pts, 2.8, 'wood', 'wood'), braced(P(0, -3), r.pts[1], 'wood', P(0, 0)), braced(P(16, -1), r.pts[4], 'wood', P(16, 2))); },
  '1-5': () => { const a = road(0, 0, 12, 0, 4), b = road(12, 0, 24, 0, 4); return merge(a, b, warren(a.pts, 2.2, 'wood', 'wood'), warren(b.pts, 2.2, 'wood', 'wood'), [[P(12, -2), P(12, 0), 'wood']]); },
  '1-6': () => { const r = road(0, 0, 20, 0, 6); return merge(r, pratt(r.pts, 3.4, 'wood', 'wood'), braced(P(0, -3), r.pts[1], 'wood', P(0, 0)), braced(P(20, -3), r.pts[5], 'wood', P(20, 0))); },

  '2-1': () => { const r = road(0, 0, 16, 0, 6); return merge(r, warren(r.pts, 2.6, 'steel', 'wood', { endWeb: 'steel' }), fan(P(0, -2.5), [r.pts[1]], 'wood'), fan(P(16, -2.5), [r.pts[5]], 'wood')); },
  '2-2': () => {
    const r = road(0, 0, 32, 0, 12);
    return merge(r, [[P(11, -3), P(32 * 4 / 12, 0), 'steel'], [P(21, -3), P(32 * 8 / 12, 0), 'steel'], [P(11, -3), P(32 * 3 / 12, 0), 'steel'], [P(21, -3), P(32 * 9 / 12, 0), 'steel']],
      warren(r.pts, 2.4, 'steel', 'wood', { endWeb: 'steel' }));
  },
  '2-3': () => { const r = road(0, 0, 24, 0, 10); return merge(r, pratt(r.pts, 4.3, 'steel', 'steel', 'steel')); },
  '2-4': () => { const r = road(0, 0, 22, 0, 8); return merge(r, warren(r.pts, 3, 'steel', 'steel'), fan(P(0, -3), [r.pts[1]], 'steel'), fan(P(22, -3), [r.pts[7]], 'steel')); },
  '2-5': () => { const r = road(0, 0, 28, 0, 10); return merge(r, pratt(r.pts, 4, 'steel', 'steel', 'steel'), fan(P(0, -3), [r.pts[1]], 'steel'), fan(P(28, -3), [r.pts[9]], 'steel')); },
  '2-6': () => { const r = road(0, 0, 26, 0, 8); const a = trussArch(P(0, -12), P(26, -12), 9, 8, 1.6, 'steel', 'steel', 0, 'steel'); return merge(r, a, [[P(0, -6), a.up[1], 'steel'], [P(26, -6), a.up[7], 'steel']]); },

  '3-1': () => {
    const G = 40, n = 10, r = road(0, 0, G, 0, n), h = 11;
    const sag = (x) => h - (h - 1.6) * (1 - ((x - G / 2) / (G / 2 + 1.5)) ** 2);
    const beams = []; let prev = P(-1.5, h);
    for (let i = 1; i < n; i++) { const x = (G * i) / n, c = P(x, sag(x)); beams.push([prev, c, 'cable'], [c, P(x, 0), 'cable']); prev = c; }
    beams.push([prev, P(G + 1.5, h), 'cable']);
    return merge(r, beams);
  },
  '3-2': () => {
    const r = road(0, 0, 36, 0, 12); const top = P(-1.5, 16);
    return merge(r, fan(top, r.pts.slice(2, 9), 'cable'), warren(r.pts.slice(8), 2.6, 'steel', 'steel'), [[P(36, -4), r.pts[11], 'steel'], [P(36, -8), P(33, -4), 'steel'], [P(33, -4), r.pts[11], 'steel'], [P(33, -4), r.pts[10], 'steel'], [P(36, -4), P(33, -4), 'steel']], warren(r.pts.slice(0, 9), 1.2, 'steel', 'wood'));
  },
  '3-3': () => {
    const r1 = road(0, 0, 1.5, 0, 1), r = road(1.5, 0, 42.5, 0, 12), r2 = road(42.5, 0, 44, 0, 1);
    const a = trussArch(P(1.5, -9.3), P(42.5, -9.3), 7, 12, 1.5, 'steel', 'steel', 0, 'steel');
    return merge(r1, r, r2, a, [[P(0, 0), P(1.5, -1.6), 'steel'], [P(1.5, -1.6), r.pts[1], 'steel'], [P(1.5, -1.6), P(1.5, 0), 'steel'], [P(1.5, -1.6), P(1.5, -5.4), 'steel'], [P(1.5, -5.4), P(1.5, -9.3), 'steel'], [P(1.5, -5.4), a.lo[1], 'steel'], [P(44, 0), P(42.5, -1.6), 'steel'], [P(42.5, -1.6), r.pts[11], 'steel'], [P(42.5, -1.6), P(42.5, 0), 'steel'], [P(42.5, -1.6), P(42.5, -5.4), 'steel'], [P(42.5, -5.4), P(42.5, -9.3), 'steel'], [P(42.5, -5.4), a.lo[11], 'steel']]);
  },
  '3-4': () => {
    const a = road(0, 0, 25, 0, 8), b = road(25, 0, 50, 0, 8);
    return merge(a, b, [[P(25, -5), P(25, 0), 'steel'], [P(25, -5), a.pts[7], 'steel'], [P(25, -5), b.pts[1], 'steel'], [P(0, -4), a.pts[1], 'steel'], [P(50, -4), b.pts[7], 'steel']],
      warren(a.pts, 2.6, 'steel', 'wood', { endWeb: 'steel' }), warren(b.pts, 2.6, 'steel', 'wood', { endWeb: 'steel' }));
  },
  '3-5': () => { const r = road(0, 0, 30, 0, 10); return merge(r, pratt(r.pts, (x) => 2.8 + 3.2 * Math.sin((Math.PI * x) / 30), 'steel', 'steel')); },
  '3-6': () => { const r = road(0, 0, 34, 5, 14); return merge(r, warren(r.pts, 3.8, 'steel', 'steel'), braced(P(0, -5), r.pts[1], 'steel', P(0, 0)), braced(P(0, -5), r.pts[2], 'steel', P(0, 0)), braced(P(34, -2), r.pts[13], 'steel', P(34, 5))); },

  '4-1': () => {
    const r = road(0, 0, 30, 0, 12);
    return merge(r, [[P(10, -11), P(10, -5.5), 'concrete'], [P(10, -5.5), P(10, 0), 'concrete'], [P(20, -11), P(20, -5.5), 'concrete'], [P(20, -5.5), P(20, 0), 'concrete'], [P(10, -5.5), P(7.5, 0), 'steel'], [P(10, -5.5), P(12.5, 0), 'steel'], [P(20, -5.5), P(17.5, 0), 'steel'], [P(20, -5.5), P(22.5, 0), 'steel']], warren(r.pts, 2.6, 'steel', 'wood', { endWeb: 'steel' }));
  },
  '4-2': () => { const r = road(0, 0, 20, 0, 8, 'road2'); return merge(r, pratt(r.pts, 4.6, 'steel', 'steel'), braced(P(0, -3), r.pts[1], 'steel', P(0, 0)), braced(P(0, -3), r.pts[2], 'steel', P(0, 0)), braced(P(20, -3), r.pts[7], 'steel', P(20, 0)), braced(P(20, -3), r.pts[6], 'steel', P(20, 0))); },
  '4-3': () => {
    const r = road(0, 0, 40, 0, 16, 'road2');
    const piers = [[P(13, -12), P(13, -6), 'concrete'], [P(13, -6), P(13, 0), 'concrete'], [P(27, -12), P(27, -6), 'concrete'], [P(27, -6), P(27, 0), 'concrete'], [P(13, -6), r.pts[4], 'concrete'], [P(13, -6), r.pts[6], 'concrete'], [P(27, -6), r.pts[10], 'concrete'], [P(27, -6), r.pts[12], 'concrete']];
    return merge(r, piers, warren(r.pts, 3.4, 'steel', 'steel'));
  },
  '4-4': () => { const r = road(0, 0, 26, 0, 13); return merge(r, warren(r.pts, 2.6, 'steel', 'steel'), [[P(13, -9), P(13, -4.5), 'concrete'], [P(13, -4.5), P(13, 0), 'concrete'], [P(13, -4.5), P(10, 0), 'steel'], [P(13, -4.5), P(16, 0), 'steel'], [P(0, -4), r.pts[2], 'steel'], [P(26, -4), r.pts[11], 'steel']]); },
  '4-5': () => { const r = road(0, 0, 18, -1.5, 6); return merge(r, warren(r.pts, 2.8, 'steel', 'wood', { endWeb: 'steel' }), fan(P(0, -2.5), [r.pts[1]], 'steel'), fan(P(18, -3.5), [r.pts[5]], 'wood')); },
  '4-6': () => { const r = road(0, 0, 24, 0, 10, 'road2'); return merge(r, warren(r.pts, 3, 'steel', 'steel'), [[P(12, -7), P(12, 0), 'concrete'], [P(12, -7), P(9.6, 0), 'concrete'], [P(12, -7), P(14.4, 0), 'concrete'], [P(0, -4), r.pts[2], 'steel'], [P(24, -4), r.pts[8], 'steel']]); },

  '5-1': () => {
    const r = road(0, 0, 10.6, 0, 3);
    r.beams[0][2] = 'road2';
    return merge(r, [[P(10.6, 0), P(12, 0), 'road'], hyd(P(0, 0), P(0, -2.2), r.pts[1], 56), [P(0, 0), P(3.533, 1.6), 'steel'], [P(3.533, 1.6), r.pts[2], 'steel'], [P(3.533, 1.6), r.pts[1], 'steel'], [r.pts[2], P(7.4, 1.4), 'wood'], [P(7.4, 1.4), r.pts[3], 'wood'], [P(3.533, 1.6), P(7.4, 1.4), 'steel']], { joints: [[10.6, 0, 'split']] });
  },
  '5-2': () => {
    const L = road(0, 0, 6, 0, 2, 'road2'), L2 = road(6, 0, 12, 0, 2), R = road(18, 0, 24, 0, 2, 'road2'), R2 = road(12, 0, 18, 0, 2);
    const lp = [...L.pts, ...L2.pts.slice(1)], rp = [...R2.pts, ...R.pts.slice(1)];
    return merge(L, L2, R, R2, warren(lp, 2.2, 'steel', 'steel'), warren(rp, 2.2, 'steel', 'steel'),
      [hyd(P(0, 0), P(0, -3), lp[2], 52), hyd(P(24, 0), P(24, -3), rp[2], 52)], { joints: [[12, 0, 'split']] });
  },
  '5-3': () => {
    const L = road(0, 0, 10, 0, 3), R = road(10, 0, 20, 0, 3);
    return merge(L, R, warren(L.pts, 2, 'steel', 'steel'), warren(R.pts, 2, 'steel', 'steel'),
      [hyd(P(0, 0), P(0, -3), L.pts[2], 48), hyd(P(20, 0), P(20, -3), R.pts[1], 48)], { joints: [[10, 0, 'split']] });
  },
  '5-4': () => {
    // a rocker: leaf over the canal, concrete counterweight under the tail over the pit, pivot
    // on the bearing. The ballast stays clear of the wall when it swings down.
    const leaf = road(-0.5, 0, 12.6, 0, 5), tail = road(-7.2, 0, -0.5, 0, 3);
    const w = warren(leaf.pts, 1.8, 'steel', 'wood', { endWeb: 'steel' });
    const k = P(-0.5, 3.4), t = tail.pts, C1 = P(-6.1, -1.4), C2 = P(-4.1, -1.4);
    const beams = [[P(-8, 0), P(-7.2, 0), 'road'], [P(-8, -3), P(-7.2, 0), 'steel'], [P(12.6, 0), P(14, 0), 'road'],
      [k, t[0], 'steel'], [k, t[1], 'steel'], [k, t[2], 'steel'], [k, w.top[0], 'steel'], [k, w.top[1], 'steel'], [k, P(-0.5, 0), 'steel'],
      [t[0], C1, 'steel'], [C1, t[1], 'concrete'], [C1, C2, 'steel'], [C2, t[1], 'concrete'], [C2, t[2], 'concrete'],
      hyd(P(-0.5, 0), P(0, -3), leaf.pts[1], 58)];
    return merge(leaf, tail, w, beams, { joints: [[-7.2, 0, 'split'], [12.6, 0, 'split'], [C1[0], C1[1], 'hinge'], [C2[0], C2[1], 'hinge']] });
  },
  '5-5': () => {
    const a = road(0, 0, 7, 0, 2), b = road(25, 0, 32, 0, 2), L = road(7, 0, 16, 0, 3), R = road(16, 0, 25, 0, 3);
    return merge(a, b, L, R, [[P(7, -3), P(7, 0), 'steel'], [P(25, -3), P(25, 0), 'steel'], [P(7, -3), a.pts[1], 'steel'], [P(25, -3), b.pts[1], 'steel'],
      hyd(P(7, 0), P(9.2, -3), L.pts[1], 64), hyd(P(25, 0), P(22.8, -3), R.pts[2], 64)],
      warren(L.pts, 1.4, 'steel', 'wood'), warren(R.pts, 1.4, 'steel', 'wood'),
    { joints: [[7, 0, 'hinge'], [16, 0, 'split'], [25, 0, 'hinge']] });
  },
  '5-6': () => {
    const L = road(0, 0, 15, 0, 5), R = road(15, 0, 30, 0, 5);
    for (const bm of [...L.beams, ...R.beams]) bm[2] = 'road2';
    return merge(L, R, warren(L.pts, 2.4, 'steel', 'steel'), warren(R.pts, 2.4, 'steel', 'steel'),
      [hyd(P(0, 0), P(0, -4), L.pts[2], 56), hyd(P(30, 0), P(30, -4), R.pts[3], 56)],
    { joints: [[15, 0, 'split']] });
  },
  '6-1': () => {
    const r = road(0, 0, 38, 6, 13, 'road2');
    return merge(r, warren(r.pts, 3, 'steel', 'steel'), [...braced(P(0, -5), r.pts[1], 'steel', P(0, 0)), ...braced(P(38, 0), r.pts[11], 'steel', P(38, 6)), [P(19, -20), P(19, -14), 'concrete'], [P(19, -14), P(19, -8), 'concrete'], [P(19, -8), P(19, -2), 'concrete'], [P(19, -2), r.pts[6], 'steel'], [P(19, -2), r.pts[7], 'steel']]);
  },
  '6-2': () => {
    const G = 70, n = 28, r = road(0, 0, G, 0, n), h = 18;
    const sag = (x) => h - (h - 2.5) * (1 - ((x - G / 2) / (G / 2 + 1.5)) ** 2);
    const beams = []; let prev = P(-1.5, h);
    for (let i = 1; i < n; i++) { const x = (G * i) / n, c = P(x, sag(x)); beams.push([prev, c, 'cable'], [c, P(x, 0), 'cable']); prev = c; }
    beams.push([prev, P(G + 1.5, h), 'cable']);
    return merge(r, beams, warren(r.pts, 1.6, 'steel', 'wood', { endWeb: 'steel' }));
  },
  '6-3': () => {
    const r = road(0, 0, 40, 0, 16, 'road2');
    return merge(r, warren(r.pts, 3.4, 'steel', 'steel'), [[P(20, -15), P(20, -7.5), 'concrete'], [P(20, -7.5), P(20, 0), 'concrete'], [P(20, -7.5), P(17.5, 0), 'concrete'], [P(20, -7.5), P(22.5, 0), 'concrete'],
      [P(0, -10), P(5, -5), 'concrete'], [P(5, -5), r.pts[2], 'steel'], [P(5, -5), r.pts[3], 'concrete'], [P(40, -10), P(35, -5), 'concrete'], [P(35, -5), r.pts[14], 'steel'], [P(35, -5), r.pts[13], 'concrete']], { joints: [[5, -5, 'hinge'], [35, -5, 'hinge'], [20, -7.5, 'hinge']] });
  },
  '6-4': () => {
    const ramp = road(0, 0, 8, 1.6, 3);
    return merge(ramp, [[P(0, -3), P(4, -2), 'steel'], [P(4, -2), ramp.pts[3], 'steel'], [P(4, -2), ramp.pts[2], 'steel'], [P(4, -2), ramp.pts[1], 'steel'], [P(0, -3), ramp.pts[1], 'steel']]);
  },
  '6-5': () => {
    const r = road(0, 0, 32, 0, 8);
    return merge(r, [[P(8, 15.5), r.pts[1], 'cable'], [P(8, 15.5), r.pts[2], 'cable'], [P(8, 15.5), r.pts[3], 'cable'], [P(16, 16.5), r.pts[3], 'cable'], [P(16, 16.5), r.pts[4], 'cable'], [P(16, 16.5), r.pts[5], 'cable'], [P(24, 15.5), r.pts[5], 'cable'], [P(24, 15.5), r.pts[6], 'cable'], [P(24, 15.5), r.pts[7], 'cable']], warren(r.pts, 2.2, 'steel', 'wood', { endWeb: 'steel' }));
  },
  '6-6': () => {
    const a = road(0, 0, 16, 0, 6, 'road2'), b = road(40, 0, 56, 0, 6, 'road2'), L = road(16, 0, 28, 0, 4), R = road(28, 0, 40, 0, 4);
    for (const bm of [...L.beams, ...R.beams]) bm[2] = 'road2';
    return merge(a, b, L, R, warren(a.pts, 2.6, 'steel', 'wood', { endWeb: 'steel' }), warren(b.pts, 2.6, 'steel', 'wood', { endWeb: 'steel' }), warren(L.pts, 2, 'steel', 'steel'), warren(R.pts, 2, 'steel', 'steel'),
      [[P(16, -3), P(16, 0), 'steel'], [P(40, -3), P(40, 0), 'steel'], [P(16, -3), a.pts[5], 'steel'], [P(40, -3), b.pts[1], 'steel'], [P(0, -4), a.pts[1], 'steel'], [P(56, -4), b.pts[5], 'steel'],
        hyd(P(16, 0), P(16, -3), L.pts[2], 60), hyd(P(40, 0), P(40, -3), R.pts[2], 60)],
    { joints: [[16, 0, 'hinge'], [28, 0, 'split'], [40, 0, 'hinge']] });
  },
};
